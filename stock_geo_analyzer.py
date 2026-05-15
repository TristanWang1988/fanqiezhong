#!/usr/bin/env python3
"""实时国际时事 + 股票分析工具（CLI）

功能：
1. 拉取股票近期行情（Yahoo Finance, 经 yfinance）
2. 拉取相关新闻（Google News RSS）
3. 基于关键词对国际局势/宏观风险进行启发式打分
4. 合成事件风险 + 价格动量，给出操作参考（非投资建议）
"""

from __future__ import annotations

import argparse
import datetime as dt
import math
import statistics
import sys
import textwrap
import urllib.parse
import xml.etree.ElementTree as ET
from dataclasses import dataclass
from typing import Iterable

import requests
import yfinance as yf


GEOPOLITICAL_KEYWORDS = {
    "war": -3.0,
    "conflict": -2.2,
    "sanction": -2.0,
    "tariff": -1.5,
    "attack": -2.8,
    "ceasefire": +1.6,
    "peace": +2.2,
    "deal": +1.2,
    "agreement": +1.0,
    "election": -0.4,
    "inflation": -1.2,
    "rate hike": -1.3,
    "rate cut": +1.1,
    "recession": -2.5,
    "stimulus": +1.3,
    "oil spike": -1.4,
    "supply chain": -0.7,
    "shipping disruption": -1.7,
}

POSITIVE_WORDS = {"beats", "surge", "growth", "upgrade", "strong", "record", "optimism"}
NEGATIVE_WORDS = {"miss", "drop", "downgrade", "weak", "lawsuit", "probe", "fraud", "risk"}


@dataclass
class NewsItem:
    title: str
    link: str
    published: str


@dataclass
class PriceSnapshot:
    current: float
    change_pct_1d: float
    change_pct_20d: float
    volatility_20d: float


def fetch_price_snapshot(ticker: str) -> PriceSnapshot:
    hist = yf.Ticker(ticker).history(period="3mo", interval="1d", auto_adjust=True)
    if hist.empty or len(hist) < 25:
        raise RuntimeError(f"{ticker}: 历史行情数据不足，无法分析")

    closes = [float(x) for x in hist["Close"].tolist() if not math.isnan(float(x))]
    if len(closes) < 25:
        raise RuntimeError(f"{ticker}: 收盘价数据不足")

    current = closes[-1]
    prev = closes[-2]
    prev_20 = closes[-21]

    change_1d = (current - prev) / prev * 100
    change_20d = (current - prev_20) / prev_20 * 100

    daily_returns = []
    for i in range(1, len(closes)):
        daily_returns.append((closes[i] - closes[i - 1]) / closes[i - 1])
    vol20 = statistics.pstdev(daily_returns[-20:]) * math.sqrt(252) * 100

    return PriceSnapshot(
        current=current,
        change_pct_1d=change_1d,
        change_pct_20d=change_20d,
        volatility_20d=vol20,
    )


def _build_news_query(ticker: str, company_hint: str | None, macro: str) -> str:
    ticker_part = f'"{ticker}" stock'
    company_part = f' OR "{company_hint}"' if company_hint else ""
    macro_part = f"({macro})"
    return f"({ticker_part}{company_part}) AND {macro_part}"


def fetch_news(query: str, limit: int = 10) -> list[NewsItem]:
    encoded = urllib.parse.quote(query)
    url = f"https://news.google.com/rss/search?q={encoded}&hl=en-US&gl=US&ceid=US:en"
    resp = requests.get(url, timeout=15)
    resp.raise_for_status()

    root = ET.fromstring(resp.text)
    items = []
    for item in root.findall("./channel/item")[:limit]:
        items.append(
            NewsItem(
                title=(item.findtext("title") or "").strip(),
                link=(item.findtext("link") or "").strip(),
                published=(item.findtext("pubDate") or "").strip(),
            )
        )
    return items


def _keyword_score(text: str, mapping: dict[str, float]) -> float:
    lower = text.lower()
    score = 0.0
    for k, v in mapping.items():
        if k in lower:
            score += v
    return score


def score_news(items: Iterable[NewsItem]) -> tuple[float, list[tuple[str, float]]]:
    details: list[tuple[str, float]] = []
    for item in items:
        s = _keyword_score(item.title, GEOPOLITICAL_KEYWORDS)
        words = set(item.title.lower().replace("-", " ").split())
        s += sum(0.5 for w in POSITIVE_WORDS if w in words)
        s -= sum(0.5 for w in NEGATIVE_WORDS if w in words)
        details.append((item.title, s))

    if not details:
        return 0.0, []

    weighted = [d[1] for d in details]
    avg = sum(weighted) / len(weighted)
    return avg, details


def combine_signal(price: PriceSnapshot, news_score: float) -> tuple[float, str]:
    momentum = max(-3.0, min(3.0, price.change_pct_20d / 5.0))
    risk_adjust = -0.4 if price.volatility_20d > 45 else 0.0
    final = 0.6 * news_score + 0.7 * momentum + risk_adjust

    if final >= 1.6:
        stance = "偏多（事件与趋势共振）"
    elif final >= 0.4:
        stance = "谨慎偏多"
    elif final > -0.4:
        stance = "中性观望"
    elif final > -1.6:
        stance = "谨慎偏空"
    else:
        stance = "偏空（事件风险较高）"
    return final, stance


def fmt_pct(v: float) -> str:
    return f"{v:+.2f}%"


def run(ticker: str, company: str | None, macro: str, news_limit: int) -> int:
    snapshot = fetch_price_snapshot(ticker)
    query = _build_news_query(ticker=ticker, company_hint=company, macro=macro)
    news = fetch_news(query, limit=news_limit)
    news_score, details = score_news(news)
    final_score, stance = combine_signal(snapshot, news_score)

    now = dt.datetime.utcnow().strftime("%Y-%m-%d %H:%M UTC")
    print(f"\n=== 国际时事驱动股票分析 ({now}) ===")
    print(f"Ticker: {ticker}")
    if company:
        print(f"Company hint: {company}")
    print(f"Current: {snapshot.current:.2f}")
    print(f"1D: {fmt_pct(snapshot.change_pct_1d)} | 20D: {fmt_pct(snapshot.change_pct_20d)}")
    print(f"20D 年化波动率: {snapshot.volatility_20d:.2f}%")
    print(f"News score: {news_score:+.2f}")
    print(f"Composite score: {final_score:+.2f}")
    print(f"结论: {stance}")

    print("\n--- 相关新闻（按抓取顺序）---")
    if not details:
        print("未抓取到新闻，请稍后重试或调整查询。")
    else:
        for i, (item, score) in enumerate(zip(news, details), start=1):
            title, s = score
            print(f"{i:02d}. {title}")
            print(f"    score={s:+.2f} | {item.published}")
            print(f"    {item.link}")

    print(
        textwrap.dedent(
            """

            免责声明：
            - 该工具使用启发式关键词打分，不能替代专业投研。
            - 新闻有延迟与来源偏差，且并非全部为“实时”。
            - 任何输出都不是投资建议，请结合仓位管理与独立判断。
            """
        ).strip()
    )
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="根据国际时事分析股票（CLI）")
    parser.add_argument("ticker", help="股票代码，例如 AAPL, TSLA, NVDA")
    parser.add_argument("--company", help="公司名提示，例如 Apple")
    parser.add_argument(
        "--macro",
        default="war OR conflict OR tariff OR sanction OR inflation OR rate",
        help="宏观/地缘关键词布尔表达式",
    )
    parser.add_argument("--news-limit", type=int, default=10, help="最多抓取新闻条数")
    args = parser.parse_args()

    try:
        return run(args.ticker.upper(), args.company, args.macro, args.news_limit)
    except requests.RequestException as e:
        print(f"网络请求失败: {e}", file=sys.stderr)
        return 2
    except Exception as e:  # noqa: BLE001
        print(f"运行失败: {e}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
