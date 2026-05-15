# 国际时事股票分析工具

一个命令行工具：结合**实时新闻（Google News RSS）**与**股票行情（Yahoo Finance）**，对单只股票给出基于事件与趋势的启发式分析。

## 功能
- 获取股票近 3 个月行情，并计算：
  - 1 日涨跌幅
  - 20 日涨跌幅（趋势）
  - 20 日年化波动率（风险）
- 拉取与股票 + 国际局势关键词相关的实时新闻
- 基于关键词进行新闻情绪与地缘风险打分
- 合成“事件 + 价格动量”输出参考结论（偏多/观望/偏空）

## 快速开始
```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python stock_geo_analyzer.py NVDA --company NVIDIA
```

## 常用参数
```bash
python stock_geo_analyzer.py TSLA \
  --company Tesla \
  --macro "war OR tariff OR sanction OR inflation OR rate cut OR rate hike" \
  --news-limit 12
```

## 输出说明
- `News score`：新闻关键词打分均值
- `Composite score`：综合分数（新闻 + 20日动量 + 波动率惩罚）
- `结论`：
  - 偏多（事件与趋势共振）
  - 谨慎偏多
  - 中性观望
  - 谨慎偏空
  - 偏空（事件风险较高）

## 注意事项
- 该工具不是投资建议，只能作为研究辅助。
- “实时”依赖新闻源和行情源更新频率，存在分钟级到小时级延迟。
- 建议结合财报、估值、行业数据等二次验证。
