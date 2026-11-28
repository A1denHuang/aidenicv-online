# 形式验证入门：可运行例子

配套笔记：`content/学习笔记/形式验证/`。

2026-11-28 实测环境：Yosys 0.33、SymbiYosys（`yosys-0.33` 标签）、Z3。每个任务都在 1 秒左右完成。

| 文件                   | 任务                      | 结果                                                     |
| ---------------------- | ------------------------- | -------------------------------------------------------- |
| `counter.sby`          | `bmc` / `prove` / `cover` | PASS / PASS / PASS，第 11 步数到 9                       |
| `counter_pitfalls.sby` | `cover_naive`             | PASS，但第 1 步就“命中”：没有排除寄存器的任意初值        |
|                        | `bmc_bug`                 | FAIL，第 12 步 `a_range` 失败：注入的回绕缺陷让计数到 10 |
| `induction.sby`        | `prove_plain`             | UNKNOWN：归纳步从不可达的 193 出发，第 9 步数到 200      |
|                        | `prove_helper`            | PASS：加辅助断言 `cnt <= 9` 后归纳通过                   |
|                        | `prove_pdr`               | PASS：换用 PDR 引擎，不加辅助断言也能证明                |
| `fifo.sby`             | `prove`                   | PASS：计数、空满标志、数据完整性全部无界证明             |
|                        | `cover`                   | PASS：第 6 步写满，第 7 步满后读出，第 8 步读指针回绕    |
|                        | `bug`                     | FAIL，第 6 步 `a_count_range` 失败：满了仍写入           |

## 运行

安装 [OSS CAD Suite](https://github.com/YosysHQ/oss-cad-suite-build)（包含 Yosys、SymbiYosys 和求解器，支持 Linux、macOS、Windows），然后：

```bash
cd examples/formal
sby -f counter.sby
sby -f counter_pitfalls.sby
sby -f induction.sby
sby -f fifo.sby
```

每个任务的结果写在同名目录下，如 `fifo_bug/`。反例波形在 `<任务>/engine_0/trace.vcd`，归纳反例在 `trace_induct.vcd`，可以用 GTKWave 或 Surfer 打开，也可以直接打印成表格：

```bash
python3 vcd_table.py fifo_bug/engine_0/trace.vcd rst push pop full empty wptr rptr
```

## 说明

- 开源版 Yosys 只支持写在 `always` 块里的即时形式 `assert` / `assume` / `cover`，以及 `$past`、`$stable`、`$rose`、`$fell` 等函数，不支持完整的 SVA 序列（`##`、`|=>` 等）。完整 SVA 需要商业前端（如 Tabby CAD Suite 的 Verific）或 JasperGold、VC Formal、Questa Formal 等商业工具。
- 例子里的 `FORMAL` 宏由 `read -formal` 自动定义，仿真时这些代码不参与编译。
