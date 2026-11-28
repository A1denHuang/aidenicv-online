---
title: SVA 断言
description: SystemVerilog Assertions 学习笔记：即时断言、并发断言、时序算子、常用断言模板与面试题
date: 2026-11-28
updated: 2026-11-28
tags: [学习笔记, SVA, SystemVerilog, IC验证]
draft: false
---

# SVA 断言

断言把“设计必须满足的规则”写成仿真器和形式验证工具都能检查的代码。scoreboard 检查的是数据对不对，断言检查的是**时序和协议对不对**，而且失败时间精确到时钟沿，离 bug 发生的位置最近。

## 按顺序学习

1. [[学习笔记/SVA/01-断言基础与即时断言|01 · 断言基础与即时断言]]：断言能做什么，即时断言与并发断言的区别，action block、严重级别与断言控制。
2. [[学习笔记/SVA/02-并发断言与时序算子|02 · 并发断言与时序算子]]：采样语义、蕴含、`##` 延迟、重复算子、系统函数、`disable iff` 和空成功。
3. [[学习笔记/SVA/03-常用断言模板|03 · 常用断言模板]]：握手、超时、FIFO、状态机、独热码、格雷码、脉冲宽度等可直接改用的模板，以及 `bind` 用法。
4. [[学习笔记/SVA/面试八股|SVA 面试八股]]：高频问题与参考答案。

## 动手

本栏目的例子放在仓库 [`examples/sva/`](https://github.com/A1denHuang/aidenicv-online/tree/master/examples/sva) 中，在 Verilator 5.020 上实际运行过。用到 Verilator 5.020 不支持的算子时，正文会标为“示意代码”。

> [!tip] 和其他栏目的关系
>
> - [[项目记录/AXI4-Lite-Slave-UVM/06-SVA协议检查|AXI4-Lite 项目 · SVA 协议检查]]：在完整项目里用断言检查 AXI 握手。
> - [[IC验证周报/第37-43周知识合集|周报知识合集]]第 2 节：析取后件假通过、`disable iff` 边界的实测结果。
> - [[学习笔记/SystemVerilog/学习笔记/功能覆盖率与交叉覆盖|功能覆盖率]]：`cover property` 与 covergroup 互补。
