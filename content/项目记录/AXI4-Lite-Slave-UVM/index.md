---
title: AXI4-Lite Slave IP 与 UVM 验证平台
description: 从五通道握手、寄存器 RTL 到 UVM、SVA、51 次回归和功能覆盖率闭环的完整项目复盘
date: 2026-10-08
updated: 2026-12-18
tags: [项目记录, AXI4-Lite, SystemVerilog, UVM, IC验证]
draft: false
---

# AXI4-Lite Slave IP 与 UVM 验证平台

这个项目实现了一个**可参数化 AXI4-Lite Slave 寄存器 IP**，并围绕它搭建了包含 constrained-random stimulus、scoreboard、functional coverage、SVA 和多种子回归的 UVM 验证环境。

配套源码：[AXI-Lite-Slave-IP-SystemVerilog-UVM](https://github.com/A1denHuang/AXI-Lite-Slave-IP-SystemVerilog-UVM)

> [!important] 项目验收基线（2026-10-31，QuestaSim 10.7c / UVM 1.2）
> 50 次 UVM 回归加 1 次 directed bench，合计 **51/51 PASS**；检查 **6,703** 笔 AXI4-Lite 读写事务；UVM error/fatal 和 assertion failure 均为 0。合并功能覆盖率 **100%**（首轮为 82.14%，闭环过程见下文）。这说明当前验证计划和覆盖模型已经完成，不等价于设计已被穷尽证明。

## 结果一览

| 指标 | 结果 | 说明 |
| --- | ---: | --- |
| 回归 | 51/51 PASS | 5 个 UVM test × 10 seeds（1001–1050）+ 1 次 directed bench |
| 检查事务数 | 6,703 | 6,690 笔 UVM monitor 采样 + 13 笔 directed |
| UVM error / fatal | 0 / 0 | 逐个解析 run log |
| Assertion failure | 0 | 合并断言报告 |
| 功能覆盖率 | **100%** | `axi_lite_cg` 全部 coverpoint 与两个 cross |
| Statement / Branch | 92.72% / 100% | 仅统计 DUT `axi_lite_slave_regs.v`：51/55、26/26 |
| Condition / Expression | 100% / 100% | 8/8、22/22 FEC 项 |
| Toggle | 69.30% | 298/430，随机数据不保证每一位双向翻转 |

| 测试 | 运行 | Seeds | 每次事务 | 单次功能覆盖率 |
| --- | ---: | --- | ---: | ---: |
| smoke | 10 | 1001–1010 | 13 | 64.32% |
| random | 10 | 1011–1020 | 500 | 96.13%–98.51% |
| WSTRB | 10 | 1021–1030 | 36 | 67.16% |
| error | 10 | 1031–1040 | 20 | 63.97% |
| backpressure | 10 | 1041–1050 | 100 | 96.13%–97.92% |

单个种子不需要达到 100%：每个 test 负责一部分场景，headline 数字是 50 次运行合并后的结果。

## 项目解决什么问题

SoC 中大量控制、状态和中断寄存器需要通过处理器总线访问。这个项目把问题分成两层：

1. RTL 层接收 AXI4-Lite 五个通道上的握手，完成地址检查、字节写入和响应返回。
2. 验证层从接口重新观察每笔事务，用独立 mirror 预测寄存器内容，再用覆盖率和断言检查“测过什么”和“协议是否被遵守”。

通用 DUT 默认支持 32 位数据、8 位地址和 8 个寄存器；当前 UVM 配置实例化为 32 位数据、8 位地址和 4 个寄存器。

## 验证平台结构

```mermaid
flowchart LR
    subgraph TEST["UVM test（5 类 × 10 seeds）"]
        SEQ["sequence<br/>smoke / random / WSTRB / error / backpressure"]
    end
    SEQ --> SQR[sequencer] --> DRV[driver]
    DRV -->|"五通道 pin-level 握手<br/>AW/W 乱序、B/R ready 延迟"| IF(("axi_lite_if"))
    IF <--> DUT["DUT<br/>axi_lite_slave_regs"]
    IF --> MON[monitor]
    IF --> SVA["SVA 协议检查<br/>稳定性 / 响应顺序 / 延迟 / 复位"]
    MON -->|analysis port| SB["scoreboard<br/>独立寄存器 mirror"]
    MON -->|analysis port| COV["coverage<br/>axi_lite_cg"]
```

## 数据与检查如何流动

| 路径 | 组件                          | 作用                                            |
| ---- | ----------------------------- | ----------------------------------------------- |
| 激励 | sequence → sequencer → driver | 生成 transaction，并转换成五通道 pin-level 握手 |
| 观察 | interface → monitor           | 只在真实握手点采样，重建完整读写 transaction    |
| 判分 | monitor → scoreboard          | 维护独立寄存器 mirror，检查 data 与 response    |
| 覆盖 | monitor → coverage            | 统计命令、地址类型、WSTRB、response 和交叉场景  |
| 协议 | interface → assertions        | 检查稳定性、响应先后、延迟、非法访问和复位行为  |

## 阅读路线

1. [[项目记录/AXI4-Lite-Slave-UVM/01-协议与握手|协议与握手]]：先建立五通道和 `VALID && READY` 的判断标准。
2. [[项目记录/AXI4-Lite-Slave-UVM/02-通用寄存器RTL|通用寄存器 RTL]]：理解 AW/W 分离到达、WSTRB 和错误响应。
3. [[项目记录/AXI4-Lite-Slave-UVM/03-项目寄存器与RW1C|项目寄存器与 RW1C]]：从通用 RAM 式寄存器走向真实 CSR 行为。
4. [[项目记录/AXI4-Lite-Slave-UVM/04-UVM平台架构|UVM 平台架构]]：顺着 transaction 数据流认识各组件职责。
5. [[项目记录/AXI4-Lite-Slave-UVM/05-激励与Scoreboard|激励与 Scoreboard]]：看随机约束、专项 sequence 和 reference mirror。
6. [[项目记录/AXI4-Lite-Slave-UVM/06-SVA协议检查|SVA 协议检查]]：区分端到端功能检查与逐周期协议检查。
7. [[项目记录/AXI4-Lite-Slave-UVM/07-覆盖率与回归复盘|覆盖率与回归复盘]]：读懂 51 次回归的证据、缺口和下一步。

## 项目亮点

- 写地址 AW 与写数据 W 可以同周期或分开到达，DUT 分别缓存后再组成完整写事务。
- WSTRB 按 byte lane 控制部分写，不会覆盖未选中的字节。
- 非对齐地址和越界地址统一返回 `SLVERR`。
- driver 主动制造 AW/W 到达顺序差异和 B/R ready 延迟，覆盖 backpressure。
- monitor 通过 analysis port 同时广播给 scoreboard 与 coverage，检查和统计互不耦合。
- 回归固定记录测试名、种子、事务数、UVM 错误数和覆盖率，结果可以复现而非只看一次 GUI 波形。

## 覆盖率闭环：从 82.14% 到 100%

首轮回归（2026-10-08）全部 PASS，但合并功能覆盖率停在 82.14%。我没有靠加大随机事务数去“碰”覆盖率，而是逐个定位缺口来源，分三步修复：

```mermaid
flowchart LR
    A["首轮回归<br/>51/51 PASS<br/>功能覆盖率 82.14%"] --> B["① 修正地址 dist 权重<br/>:= 改为 :/"]
    B --> C["② 不可能的 cross 组合<br/>改为 illegal_bins"]
    C --> D["③ 补齐 16 种 WSTRB<br/>定向关闭越界 × WSTRB bin"]
    D --> E["复跑 51 次<br/>51/51 PASS<br/>功能覆盖率 100%"]
```

| # | 发现的问题 | 怎么发现的 | 修复 |
| - | --- | --- | --- |
| 1 | **激励分布写错**：地址约束用了 `:=`，权重被分给范围内每个值，合法地址实际只占约 5.9%，越界地址占约 71%，与设计意图 70/15/15 相反 | 地址 coverpoint 已是 100%，但统计各类地址的命中次数后发现比例不对 | 改为 `:/`，按整段分配权重；1000 笔事务复测合法地址占 18.7%，与理论值 17.5% 吻合 |
| 2 | **覆盖模型含不可能目标**：“合法地址 × SLVERR”和“非法地址 × OKAY”违反规格，正确的 DUT 永远命中不了 | 分析 `cx_cmd_addr_resp` 中始终为 0 的 bin | 声明为 `illegal_bins`：不再计入目标，一旦出现直接报错 |
| 3 | **激励缺少 6 种 WSTRB**：约束和定向 sequence 都没生成 `6/7/9/B/D/E` | `cp_wstrb` 与 `cx_write_addr_wstrb` 有 bin 长期未命中 | 约束覆盖全部 16 种值；WSTRB sequence 逐个遍历，并在越界地址 `0x20` 定向打出 4 个随机容易漏掉的 cross bin |

> [!tip] 这一轮的收获
> 第 1 个问题说明 **coverpoint 全部命中，不代表激励的概率分布正确**；第 2 个问题说明覆盖模型本身也要按规格审查。100% 是覆盖模型与验证计划对齐之后的结果，不是目标本身。

修复记录见源码仓库的 commit `ea40d4f`、`30f3ece`、`8227c33`，以及 `results/DIST_WEIGHT_FIX.md` 和 `results/VERIFICATION_RESULTS.md`。

## 当前边界

> [!warning] 参数化并未贯穿整个验证平台
> 通用 RTL 用 `DATA_WIDTH/ADDR_WIDTH/REG_COUNT` 参数化，但 UVM item 和 scoreboard 中仍有 `addr[1:0]`、`addr >> 2`，coverage 也固定列举 32 位数据下的 4 个寄存器与 4 位 WSTRB。因此“RTL 可参数化”不等于“整个验证环境可无修改地验证任意宽度”。

项目还提供了带 CTRL、STATUS、INTR_EN、RW1C 中断状态和 VERSION 的专用寄存器模块，但 headline 覆盖率只针对实际实例化的通用 DUT。这个范围必须在简历或面试中说清楚。

## 一句话面试表达

> 我实现了一个支持 AW/W 解耦、WSTRB、地址错误响应和 backpressure 的 AXI4-Lite Slave Register IP，并用 UVM monitor 广播到 scoreboard 与 coverage，配合接口级 SVA 做 50 个种子回归；51 次运行全部通过。首轮功能覆盖率只有 82.14%，我定位出一个地址约束权重写错的激励 bug、一组规格上不可能的 cross bin 和 6 种没生成的 WSTRB，修复后合并功能覆盖率达到 100%。

## 延伸阅读

- [[学习笔记/SystemVerilog/学习笔记/index|SystemVerilog 学习笔记]]
