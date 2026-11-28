---
title: 形式验证 04 · 实战：形式验证同步 FIFO
description: 对一个同步 FIFO 做完整的形式验证：计数与空满标志、不溢出、用任意位置跟踪证明数据按序原样输出、辅助断言、cover，以及用注入缺陷检验断言
date: 2026-11-28
updated: 2026-11-28
tags: [学习笔记, 形式验证, SymbiYosys, FIFO]
draft: false
---

# 04 · 实战：形式验证同步 FIFO

[[学习笔记/形式验证/index|返回形式验证目录]] · 上一篇：[[学习笔记/形式验证/03-归纳证明与辅助断言|03 · 归纳证明与辅助断言]]

> [!success] 实测说明
> 代码为 [`examples/formal/fifo.sv`](https://github.com/A1denHuang/aidenicv-online/blob/master/examples/formal/fifo.sv) 和 `fifo.sby`，2026-11-28 在 Yosys 0.33 + SymbiYosys + Z3 上运行。三个任务都在几秒内完成。

## 被测设计

4 深度、8 位宽的同步 FIFO，读写指针比地址多一位，用最高位区分空和满；读数据直接从存储器输出（first-word fall-through）。

```systemverilog
wire do_push = push && !full;
wire do_pop  = pop && !empty;
// 写：mem[wptr[AW-1:0]] <= wdata; wptr <= wptr + 1
// 读：rptr <= rptr + 1
assign rdata = mem[rptr[AW-1:0]];
assign empty = (wptr == rptr);
assign full  = (wptr[AW] != rptr[AW]) && (wptr[AW-1:0] == rptr[AW-1:0]);
```

同步 FIFO 的仿真验证见 [[项目记录/FIFO-RTL-Cocotb/index|同步 FIFO RTL 与 cocotb 验证]]。那个项目的 RTL 细节与这里不同，但要检查的性质基本一致，可以对照两种方法的思路。

## 要证明什么

| 类别 | 性质                                                  |
| ---- | ----------------------------------------------------- |
| 计数 | 写指针减读指针（FIFO 中的元素个数）不超过深度         |
| 标志 | `full` 当且仅当个数等于深度；`empty` 当且仅当个数为 0 |
| 数据 | 读出的每个数据都等于当初写入的数据，而且顺序不变      |

注意，这里**没有**对 push 和 pop 写任何 assume：满了还 push、空了还 pop、同时 push 和 pop 都是合法输入，FIFO 必须正确处理。约束越少，证明越有价值。

## 计数与标志

```systemverilog
wire [AW:0] f_count = wptr - rptr;
always_comb if (past_valid) begin
  a_count_range: assert (f_count <= DEPTH);
  a_full_def:    assert (full  == (f_count == DEPTH));
  a_empty_def:   assert (empty == (f_count == 0));
end
```

## 数据完整性：跟踪任意一个位置

最直接的想法是在形式检查代码里搭一个参考队列，但这样状态太多，证明很难收敛。常用技巧是**只跟踪一个位置**：

```systemverilog
(* anyconst *) logic [AW:0] f_ptr;   // 求解器任选的一个指针值，之后保持不变
logic          f_valid;              // 这个位置已写入、还没读出
logic [DW-1:0] f_data;               // 写进这个位置的数据

always_ff @(posedge clk)
  if (rst) f_valid <= 1'b0;
  else begin
    if (do_push && wptr == f_ptr) begin f_valid <= 1'b1; f_data <= wdata; end
    if (do_pop  && rptr == f_ptr) f_valid <= 1'b0;
  end

always_comb if (past_valid && !rst)
  if (!empty && rptr == f_ptr && f_valid) a_data: assert (rdata == f_data);
```

`(* anyconst *)` 告诉工具：`f_ptr` 是一个任意的常量。证明对**某一个任意选定**的位置成立，就等于对**所有**位置成立，因为求解器可以选任何值来找反例。用指针（含最高位）而不是地址作为标识，同一个地址在第二圈被复用时也能区分。

“顺序不变”也包含在这条断言里：读到 `f_ptr` 位置时数据正确，而读指针是按顺序递增的。

## 辅助断言

只写上面这些，k-induction 的归纳步会失败（实测把下面两条删掉后结果是 UNKNOWN）：归纳步可以从“`f_valid` 为 1，但 `f_ptr` 早就被读出过”或“存储器里的数据已被改写”这样的不可达状态出发。按 [[学习笔记/形式验证/03-归纳证明与辅助断言|03]] 的方法补上两条不变量：

```systemverilog
wire f_in_fifo = (f_ptr - rptr) < f_count;   // f_ptr 落在 [rptr, wptr) 之间

always_comb if (past_valid && !rst) begin
  a_valid_iff_in: assert (f_valid == f_in_fifo);              // 跟踪标志与指针区间一致
  if (f_valid) a_mem_hold: assert (mem[f_ptr[AW-1:0]] == f_data); // 存储内容没有被改写
end
```

## cover：确认场景真的能发生

```systemverilog
always_ff @(posedge clk) if (past_valid && !$past(rst)) begin
  c_full:          cover (full);
  c_full_then_pop: cover ($past(full) && $past(pop) && !full);
  c_wrap:          cover (rptr == DEPTH + 1);   // 读指针已经回绕一圈
end
```

## 结果

```text
[fifo_prove] summary: engine_0 (smtbmc z3) returned pass for basecase
[fifo_prove] summary: engine_0 (smtbmc z3) returned pass for induction
[fifo_prove] DONE (PASS, rc=0)

[fifo_cover] summary:   reached cover statement fifo.c_full ... in step 6
[fifo_cover] summary:   reached cover statement fifo.c_full_then_pop ... in step 7
[fifo_cover] summary:   reached cover statement fifo.c_wrap ... in step 8
[fifo_cover] DONE (PASS, rc=0)
```

所有断言无界证明通过，三个 cover 都可达，说明证明不是靠过约束得来的。

cover 波形的第 0 步还能看到一个细节：复位前 `wptr = 2`、`rptr = 4`，正是 [[学习笔记/形式验证/02-SymbiYosys上手|02]] 中说的“寄存器初值任意”。

## 检验断言：注入缺陷

证明通过后，还要确认断言**真的会失败**。`bug` 任务把写使能改成 `do_push = push`（满了仍然写入）：

```text
[fifo_bug] summary:   failed assertion fifo.a_count_range ... in step 6
[fifo_bug] DONE (FAIL, rc=2)
```

```text
$ python3 vcd_table.py fifo_bug/engine_0/trace.vcd rst push pop full empty wptr rptr
step       rst      push       pop      full     empty      wptr      rptr
   0         1         1         0         0         1         0         0
   1         0         1         0         0         1         0         0
   2         0         1         0         0         0         1         0
   3         0         1         0         0         0         2         0
   4         0         1         0         0         0         3         0
   5         0         1         0         1         0         4         0
   6         0         1         0         0         0         5         0
```

第 5 步 FIFO 已满，`push` 仍为高，第 6 步写指针走到 5，个数变成 5，超过深度。求解器只用了 6 拍：复位后连续写入。

再试一个数据缺陷：只在写指针为 3 时把写入数据取反。这次失败的是辅助断言 `a_mem_hold`，同样定位到了出错的写操作。辅助断言不只帮助证明收敛，也是额外的检查点。

## 和仿真对比

|                          | cocotb 仿真              | 形式验证                           |
| ------------------------ | ------------------------ | ---------------------------------- |
| 激励                     | 手写定向测试 + 随机序列  | 不写激励，工具探索所有输入         |
| 数据检查                 | Python 参考队列          | 任意位置跟踪 + 两条辅助断言        |
| 同时读写、满时写、空时读 | 需要专门构造             | 自动覆盖                           |
| 结论                     | 跑过的序列都正确         | 任何输入序列下都正确               |
| 代价                     | 测试和参考模型的代码量大 | 断言要写得准，证明不收敛时需要分析 |

这样的小模块适合用形式验证签核。放到系统里之后，FIFO 的上下游行为仍要靠仿真验证。

## 检查清单

- [ ] 对输入不加多余的 assume，满时写、空时读、同时读写都允许
- [ ] 数据完整性用 `anyconst` 跟踪任意一个位置
- [ ] 归纳失败时，补的是 assert 形式的辅助断言
- [ ] 写满、满后读出、指针回绕都有 cover 且可达
- [ ] 至少注入一个缺陷，确认断言会失败

## 页面导航

- 上一篇：[[学习笔记/形式验证/03-归纳证明与辅助断言|03 · 归纳证明与辅助断言]]
- 下一个主题：[[学习笔记/CDC与异步FIFO/index|CDC 与异步 FIFO]]
