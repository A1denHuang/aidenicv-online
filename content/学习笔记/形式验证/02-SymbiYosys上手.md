---
title: 形式验证 02 · SymbiYosys 上手
description: 安装 OSS CAD Suite；.sby 文件结构；用模 10 计数器跑通 bmc、prove、cover；读懂反例；past_valid 写法与寄存器初值任意的坑
date: 2026-11-28
updated: 2026-11-28
tags: [学习笔记, 形式验证, SymbiYosys]
draft: false
---

# 02 · SymbiYosys 上手

[[学习笔记/形式验证/index|返回形式验证目录]] · 上一篇：[[学习笔记/形式验证/01-形式验证是什么|01 · 形式验证是什么]]

> [!success] 实测说明
> 本页命令和输出来自 2026-11-28 在 Yosys 0.33 + SymbiYosys + Z3 上的实际运行。代码见 [`examples/formal/`](https://github.com/A1denHuang/aidenicv-online/tree/master/examples/formal) 中的 `counter.sv`、`counter.sby` 和 `counter_pitfalls.sby`。

## 安装

最省事的方法是下载 YosysHQ 发布的 [OSS CAD Suite](https://github.com/YosysHQ/oss-cad-suite-build)：一个压缩包里包含 Yosys、SymbiYosys（命令 `sby`）、多种求解器，以及 Icarus Verilog、Verilator、GTKWave，支持 Linux、macOS 和 Windows。解压后执行其中的环境脚本即可。

```bash
sby --help     # 能打印帮助信息就说明装好了
```

## 被测设计

一个模 10 计数器：复位清零，`en` 为高时加 1，数到 9 后回到 0。

```systemverilog
module counter (input logic clk, rst, en, output logic [3:0] cnt);
  always_ff @(posedge clk)
    if (rst)     cnt <= 4'd0;
    else if (en) cnt <= (cnt == 4'd9) ? 4'd0 : cnt + 4'd1;
```

## 写形式检查代码

```systemverilog
`ifdef FORMAL
  logic past_valid = 1'b0;
  always_ff @(posedge clk) past_valid <= 1'b1;

  always_comb if (!past_valid) assume (rst);               // 第一拍必须复位

  always_ff @(posedge clk)
    if (past_valid && !$past(rst)) a_range: assert (cnt <= 4'd9);

  always_ff @(posedge clk)
    if (past_valid && !$past(rst)) c_nine: cover (cnt == 4'd9);
`endif
```

三个要点：

1. **`FORMAL` 宏**：`read -formal` 读入文件时自动定义。检查代码放在 `` `ifdef FORMAL `` 里，不影响仿真和综合。
2. **`past_valid`**：形式工具里，第 0 拍没有“上一拍”，`$past()` 的值是任意的。用一个初值为 0、第一个时钟沿后变成 1 的寄存器，把第 0 拍排除掉。这是形式验证里最常见的写法。
3. **复位约束**：`assume (rst)` 让第一拍一定是复位。没有这条，工具会从任意状态开始。

## `.sby` 文件

```ini
[tasks]
bmc
prove
cover

[options]
bmc: mode bmc
bmc: depth 20
prove: mode prove
cover: mode cover
cover: depth 20

[engines]
smtbmc z3

[script]
read -formal counter.sv
prep -top counter

[files]
counter.sv
```

| 段          | 作用                                                                                                                |
| ----------- | ------------------------------------------------------------------------------------------------------------------- |
| `[tasks]`   | 定义任务名。一个文件可以跑多个任务，`任务名:` 开头的行只对该任务生效                                                |
| `[options]` | `mode`：`bmc` 有界检查，`prove` 无界证明，`cover` 生成覆盖波形；`depth`：BMC 和 cover 的拍数，以及 k-induction 的 k |
| `[engines]` | 用哪个引擎和求解器。`smtbmc z3` 最通用；`abc pdr` 是 PDR 引擎，只用于 `prove`                                       |
| `[script]`  | Yosys 命令：读文件、指定顶层                                                                                        |
| `[files]`   | 要复制到任务目录里的文件                                                                                            |

运行：

```bash
sby -f counter.sby
```

## 读结果

实测输出（只保留结论行）：

```text
[counter_bmc]   DONE (PASS, rc=0)
[counter_prove] DONE (PASS, rc=0)
[counter_cover] summary:   reached cover statement counter.c_nine ... in step 11
[counter_cover] DONE (PASS, rc=0)
```

- `bmc` PASS：复位后 20 拍内没有违反断言的输入序列。
- `prove` PASS：断言在任何时候都成立。
- `cover` PASS：在第 11 步到达 `cnt == 9`，波形在 `counter_cover/engine_0/trace0.vcd`。第 0 步复位，之后连续 9 拍 `en=1`，加上 cover 在时钟沿采样的一拍，刚好 11 步。

**每个任务都有自己的目录**，如 `counter_prove/`，里面有完整日志 `logfile.txt` 和引擎输出。

## 看一个反例

把回绕条件故意写错成 `cnt == 10`，再跑 BMC（`counter_pitfalls.sby` 的 `bmc_bug` 任务）：

```text
[counter_pitfalls_bmc_bug] engine_0: ##   BMC failed!
[counter_pitfalls_bmc_bug] engine_0: ##   Assert failed in counter: a_range
[counter_pitfalls_bmc_bug] summary:   failed assertion counter.a_range ... in step 12
[counter_pitfalls_bmc_bug] summary: counterexample trace: counter_pitfalls_bmc_bug/engine_0/trace.vcd
[counter_pitfalls_bmc_bug] DONE (FAIL, rc=2)
```

反例波形可以用 GTKWave 打开。不想开波形工具时，可以用例子目录里的 `vcd_table.py` 打印成表格：

```text
$ python3 vcd_table.py counter_pitfalls_bmc_bug/engine_0/trace.vcd rst en cnt
step       rst        en       cnt
   0         1         1         0
   1         0         1         0
   2         0         1         1
 ...
  10         0         1         9
  11         0         1        10
  12         0         1         0
```

第 11 步 `cnt` 变成 10，断言在第 12 步的时钟沿采样到它而失败。求解器选择了最直接的路径：复位后一直 `en=1`。

## 坑：寄存器初值是任意的

形式工具里，没有复位过的寄存器初值是**任意值**，求解器会挑对它最有利的值。把 cover 里的 `past_valid && !$past(rst)` 去掉（`cover_naive` 任务）：

```systemverilog
always_ff @(posedge clk) c_nine: cover (cnt == 4'd9);   // 错误写法
```

```text
[counter_pitfalls_cover_naive] summary:   reached cover statement counter.c_nine ... in step 1
```

第 1 步就“命中”了：求解器直接让 `cnt` 的初值等于 9，根本没有经过计数。如果你只看到 PASS 就放心，会以为“数到 9”的场景已经验证过了。

同样的问题也会让断言假失败：没有复位约束时，工具可以从 `cnt = 15` 开始，断言立刻失败，而这个状态在真实电路里永远不会出现。

**规则**：所有 assert 和 cover 都用 `past_valid` 和复位条件把初始状态排除掉；看 cover 结果时，检查命中的步数是否合理。

## 检查清单

- [ ] 检查代码放在 `` `ifdef FORMAL `` 里
- [ ] 用 `past_valid` 排除第 0 拍，第一拍约束为复位
- [ ] 每个任务都看 `DONE` 行的状态，不只看有没有报错
- [ ] cover 命中的步数符合预期，不是靠任意初值“命中”
- [ ] 反例先在波形或表格中找到第一拍异常，再判断是设计、断言还是约束的问题

## 页面导航

- 上一篇：[[学习笔记/形式验证/01-形式验证是什么|01 · 形式验证是什么]]
- 下一篇：[[学习笔记/形式验证/03-归纳证明与辅助断言|03 · 归纳证明与辅助断言]]
