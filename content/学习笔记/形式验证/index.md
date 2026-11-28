---
title: 形式验证入门
description: 用开源工具 SymbiYosys 学形式属性验证：基本概念、BMC 与无界证明、k-induction 与辅助断言、同步 FIFO 实战
date: 2026-11-28
updated: 2026-11-28
tags: [学习笔记, 形式验证, SVA, IC验证]
draft: false
---

# 形式验证入门

仿真只能检查**跑过的**激励；形式验证用数学方法检查**所有可能的**输入序列。断言在形式工具里要么被证明在任何情况下都成立，要么得到一条能复现失败的反例波形。

这一组笔记用开源的 SymbiYosys 动手，所有例子都能在自己电脑上运行。概念和方法与 JasperGold、VC Formal、Questa Formal 等商业工具相同。

## 按顺序学习

1. [[学习笔记/形式验证/01-形式验证是什么|01 · 形式验证是什么]]：和仿真的区别，assert / assume / cover 在形式验证里的作用，BMC 与无界证明，适合和不适合的场景。
2. [[学习笔记/形式验证/02-SymbiYosys上手|02 · SymbiYosys 上手]]：`.sby` 文件结构，用一个计数器跑通 bmc、prove、cover，读懂反例，避开“寄存器初值任意”的坑。
3. [[学习笔记/形式验证/03-归纳证明与辅助断言|03 · 归纳证明与辅助断言]]：为什么证明会得到 UNKNOWN，什么是归纳反例，怎样写辅助断言，什么时候换引擎。
4. [[学习笔记/形式验证/04-实战-同步FIFO|04 · 实战：形式验证同步 FIFO]]：标志正确性、不溢出、用任意位置跟踪证明数据完整性，并用注入缺陷检验断言。

## 先修

- [[学习笔记/SVA/index|SVA 断言]]：至少读完 01 和 02。形式验证的输入就是断言。
- [[学习笔记/数字电路/index|数字电路]]中的时序逻辑与状态机。

## 动手

例子在仓库 [`examples/formal/`](https://github.com/A1denHuang/aidenicv-online/tree/master/examples/formal)，2026-11-28 在 Yosys 0.33 + SymbiYosys + Z3 上运行过，各任务的预期结果写在 README 里。

> [!note] 开源工具的 SVA 支持
> 开源版 Yosys 只支持写在 `always` 块里的即时形式 `assert` / `assume` / `cover` 和 `$past` 等函数，不支持 `##`、`|=>` 这类 SVA 序列。所以本栏目的例子用“`always_ff` + `$past`”的写法表达时序关系。这种写法在商业工具里同样能用，换成完整 SVA 后含义不变。
