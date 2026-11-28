---
title: 资源收藏
description: 经过筛选的 IC 验证资料：免费标准文档、方法学教程、开源工具、开源验证工程、经典论文与书籍
date: 2026-09-09
updated: 2026-11-28
tags: [资源收藏, IC验证]
draft: false
---

# 资源收藏

只收录长期有用、来源可靠的资料。每条注明适合什么时候看。链接最后核对日期：2026-11-28。

## 标准文档（免费）

| 资料                                                                        | 说明                                                                                                                                                                            |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [IEEE 1800-2023 SystemVerilog](https://standards.ieee.org/ieee/1800/7743/)  | SystemVerilog 语言参考手册（LRM），语法和语义的最终依据。由 Accellera 赞助，可以通过 [IEEE GET Program](https://ieeexplore.ieee.org/browse/standards/get-program/page) 免费下载 |
| IEEE 1800.2-2020 UVM                                                        | UVM 标准，同样由 Accellera 赞助，可以在上面的 IEEE GET Program 页面免费下载                                                                                                     |
| [Accellera UVM 下载页](https://www.accellera.org/downloads/standards/uvm)   | UVM 参考实现（类库源码）各版本下载；当前版本也在 [GitHub](https://github.com/accellera-official/uvm-core) 上                                                                    |
| [Arm AMBA 规范](https://www.arm.com/architecture/system-architectures/amba) | APB、AHB、AXI、CHI 等总线协议规范，可免费获取                                                                                                                                   |

> [!tip] 怎么用 LRM
> LRM 不适合从头读。遇到“这个语法到底什么意思”“两个仿真器结果不一样谁对”时，按章节查。常查的章节：第 4 章调度语义，第 16 章断言，第 18 章约束随机，第 19 章功能覆盖率。

## 教程与方法学

| 资料                                                                              | 适合                                                                                                                               |
| --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| [Verification Academy](https://verificationacademy.com/)                          | Siemens 维护。UVM Cookbook、Coverage Cookbook 和大量视频课程，免费注册。学 UVM 时的主要参考                                        |
| [ChipVerify](https://www.chipverify.com/)                                         | Verilog、SV、UVM 语法的短例子，适合查某个语法怎么写                                                                                |
| [HDLBits](https://hdlbits.01xz.net/)                                              | 在线 Verilog 练习题，带自动判题。适合零基础阶段练 RTL                                                                              |
| [EDA Playground](https://www.edaplayground.com/)                                  | 在浏览器里运行 SV / UVM 代码，可选多种仿真器。适合验证一个小语法点，不用装工具                                                     |
| [OpenTitan DV 入门](https://opentitan.org/book/doc/getting_started/setup_dv.html) | 一个大型开源芯片项目的验证流程：验证计划、testbench 骨架、回归工具 dvsim，页内链接到完整的 DV 方法学文档。最接近工业实践的公开资料 |

## 论文

| 资料                                                           | 说明                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [DVCon 论文库](https://dvcon-proceedings.org/)                 | DVCon 美国、欧洲、中国、印度、日本、台湾历年论文和演讲，可按标题和年份检索。遇到工程问题时先在这里搜                                                                                                                                                                                                                                                                                                                                                                 |
| [Sunburst Design 论文](http://www.sunburst-design.com/papers/) | Clifford Cummings 的经典论文。必读：_Nonblocking Assignments in Verilog Synthesis, Coding Styles That Kill!_（阻塞与非阻塞赋值）、_SystemVerilog Event Regions, Race Avoidance & Guidelines_（调度区域与竞争），_Simulation and Synthesis Techniques for Asynchronous FIFO Design_（异步 FIFO，本站 [[学习笔记/CDC与异步FIFO/03-异步FIFO设计\|异步 FIFO 设计]] 的结构参考），以及 _Clock Domain Crossing (CDC) Design & Verification Techniques Using SystemVerilog_ |

## 开源工具

| 工具             | 用途                                                                                                                 | 文档                                                     |
| ---------------- | -------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Verilator        | 高速开源仿真器，二值，持续补齐 SV 和 SVA 支持                                                                        | [Verilator 文档](https://verilator.org/guide/latest/)    |
| Icarus Verilog   | 四值开源仿真器，适合 RTL 练习和 cocotb 后端                                                                          | [Icarus 文档](https://steveicarus.github.io/iverilog/)   |
| cocotb           | 用 Python 写 testbench                                                                                               | [cocotb 文档](https://docs.cocotb.org/)                  |
| SymbiYosys       | 基于 Yosys 的开源形式验证前端，支持有界证明、无界证明和 cover，本站 [[学习笔记/形式验证/index\|形式验证入门]] 使用它 | [sby 文档](https://yosyshq.readthedocs.io/projects/sby/) |
| OSS CAD Suite    | YosysHQ 发布的开源 EDA 工具合集：Yosys、SymbiYosys、求解器、Icarus、Verilator、GTKWave，支持 Linux、macOS、Windows   | [GitHub](https://github.com/YosysHQ/oss-cad-suite-build) |
| GTKWave / Surfer | 开源波形查看器                                                                                                       |                                                          |

## 开源验证工程

读真实项目的 testbench，比读教程更能看出工程上的取舍。

| 项目                                                                          | 看什么                                                                                |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| [OpenTitan](https://github.com/lowRISC/opentitan)                             | `hw/ip/*/dv/` 下每个 IP 的 UVM 环境、Hjson 验证计划和 SVA；`hw/dv/sv/` 下的通用 DV 库 |
| [Accellera UVM 参考实现](https://github.com/accellera-official/uvm-core)      | 遇到 UVM 行为不确定时直接读源码，比如 `uvm_root.svh` 里命令行参数的解析               |
| [qingxuanxx/sv_uvm_axi_notes](https://github.com/qingxuanxx/sv_uvm_axi_notes) | 本站 SV / UVM 学习笔记的引用来源                                                      |

## 书籍

| 书                                                          | 说明                                                          |
| ----------------------------------------------------------- | ------------------------------------------------------------- |
| _SystemVerilog for Verification_，Chris Spear、Greg Tumbush | SV 验证入门的标准教材。本站 SV 笔记按这本书的章节顺序组织     |
| 《UVM 实战》，张强                                          | 中文 UVM 入门书，从一个简单平台开始逐步引入各个机制           |
| _The UVM Primer_，Ray Salemi                                | 篇幅短，按设计模式讲 UVM 为什么这样设计，适合学完基础后补概念 |
| _SystemVerilog Assertions Handbook_，Ben Cohen 等           | SVA 的系统参考书，例子多                                      |

## 站内相关

- [[速查手册/index|速查手册]]：命令和参数速查
- [[术语表|验证术语表]]：缩写和术语
- [[学习路线|学习路线]]：按阶段的阅读顺序
