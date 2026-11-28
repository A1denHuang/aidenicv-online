# SVA 断言：可运行例子

配套笔记：`content/学习笔记/SVA/`。

2026-11-28 实测环境：Verilator 5.020（Ubuntu 24.04 软件源版本）。以下失败时间均为该环境的结果，换仿真器后可能相差一拍。

| 文件           | 内容                                                                                                       | 预期结果                                                           |
| -------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `handshake.sv` | valid/ready 握手的三条规则：valid 保持、data 稳定、复位释放时 valid 为 0；第三笔传输故意违反规则 2         | 只有 `a_data_stable` 在 85 ns 失败 1 次，最后打印 `handshakes = 3` |
| `fifo_bind.sv` | 用 `bind` 把检查器挂到 FIFO 上：无 X、空满互斥、计数范围、满写不改计数，外加一条即时断言                   | 全部通过，最后打印 `full=0 empty=1, 全部断言通过`                  |
| `templates.sv` | `content/学习笔记/SVA/03-常用断言模板.md` 中 T3–T10 的模板；每个模板都有一个 `+define+BUG_<名称>` 负向用例 | 不加 define 时无失败；加 define 后只有对应模板失败，结果见下表     |

## Verilator

```bash
cd examples/sva
verilator --binary --assert --timing -Wno-fatal handshake.sv -o handshake
./obj_dir/handshake +verilator+error+limit+10
```

Verilator 默认在第一个 `$error` 处停止仿真。`+verilator+error+limit+10` 让它继续跑，这样才能看到后面的打印。

把 `fifo_bind.sv` 中的 `cnt + (push && !full)` 改成 `cnt + (push)`，可以看到 `a_cnt_range` 和 `a_push_full` 在 85 ns 同时失败。

## 模板负向用例

```bash
verilator --binary --assert --timing -Wno-fatal +define+BUG_GRAY templates.sv -o t
./obj_dir/t +verilator+error+limit+100
```

| define        | 首次失败                                     | 说明                                                                                |
| ------------- | -------------------------------------------- | ----------------------------------------------------------------------------------- |
| 无            | 无                                           | 正向激励全部通过                                                                    |
| `BUG_TIMEOUT` | 155 ns `a_timeout`                           | 请求后 10 拍才应答，超过 `TIMEOUT=8`                                                |
| `BUG_ORPHAN`  | 75 ns `a_no_orphan_ack`                      | 没有未完成请求时出现 ack                                                            |
| `BUG_FSM`     | 105 ns `a_fsm_idle_next`                     | IDLE 直接跳到 DONE                                                                  |
| `BUG_GRAY`    | 155 ns `a_gray`                              | 0110 → 0101，两位同时变化                                                           |
| `BUG_PULSE`   | 185 ns `a_pulse`                             | 脉冲保持 2 拍                                                                       |
| `BUG_GNT`     | 215 ns `a_gnt_mutex`，225 ns `a_gnt_has_req` | 同时授权两方；授权给没有请求的一方                                                  |
| `BUG_X`       | Verilator 上**不会失败**                     | Verilator 是二值仿真器，`'x` 被当成 0。这条负向用例需要在 Questa 等四值仿真器上运行 |

## Questa

```bash
vlog -sv handshake.sv
vsim -c tb -do "run -all; quit -f"
```

## 已知限制

**激励要在下降沿驱动。** 最初版本的 testbench 在上升沿用非阻塞赋值驱动激励。按 IEEE 1800 的调度语义，这样写不会和 `always_ff` 竞争；但在 Verilator 5.020 上，`always_ff` 和并发断言有时会读到 testbench 本拍刚赋的新值，导致 `a_no_orphan_ack` 在正向激励下误报。改为下降沿驱动后，各工具的结果一致。正式平台建议用 clocking block 驱动。

**Verilator 是二值仿真器。** `$isunknown` 类检查在 Verilator 上永远不会失败，要用四值仿真器验证。

Verilator 5.020 不支持序列里的 `##N`、`##[m:n]`、`[*N]` 这类时序算子，也不支持 `s_eventually`。笔记中用到这些算子的例子标为“示意代码”，需要用商业仿真器或更新版本的 Verilator 运行。
