---
title: UVM 命令行参数
description: UVM 内建的 plusargs：选择测试、调整 verbosity、超时与错误上限、命令行 override 与配置、phase/objection/config_db 追踪；以及常用调试函数
date: 2026-11-28
updated: 2026-11-28
tags: [速查手册, UVM]
draft: false
---

# UVM 命令行参数

[[速查手册/index|返回速查手册]]

这些参数由 UVM 库在运行时解析，**不需要重新编译**，直接加在仿真运行命令后面（如 `./simv`、`xrun`、`vsim`）。适用于 UVM-1.2 和 IEEE 1800.2 参考实现；UVM-1.1d 中个别参数行为略有差异。

## 最常用

| 参数                                    | 作用                                               | 例子                           |
| --------------------------------------- | -------------------------------------------------- | ------------------------------ |
| `+UVM_TESTNAME=<test>`                  | 选择要运行的 test 类，覆盖 `run_test()` 中的默认名 | `+UVM_TESTNAME=fifo_full_test` |
| `+UVM_VERBOSITY=<level>`                | 设置全局 verbosity                                 | `+UVM_VERBOSITY=UVM_HIGH`      |
| `+UVM_TIMEOUT=<time>,<overridable>`     | 全局超时，防止仿真挂死                             | `+UVM_TIMEOUT=1000000,NO`      |
| `+UVM_MAX_QUIT_COUNT=<n>,<overridable>` | 累计 n 个 `UVM_ERROR` 后结束仿真                   | `+UVM_MAX_QUIT_COUNT=10,NO`    |

- verbosity 从低到高：`UVM_NONE` < `UVM_LOW` < `UVM_MEDIUM` < `UVM_HIGH` < `UVM_FULL` < `UVM_DEBUG`。消息的 verbosity **小于等于**当前设置时才打印，默认是 `UVM_MEDIUM`。
- `<overridable>` 写 `NO` 时，代码里再调用 `set_timeout()` 或 `set_max_quit_count()` 不会覆盖命令行的值；写 `YES` 时代码可以改。
- `+UVM_TIMEOUT` 的数值按 UVM 包编译时的时间单位解释。不同站点的预编译库时间单位可能不同（如 1 ps 或 1 ns），第一次用时打印一下实际超时时间确认。

## 精细控制消息

```text
+uvm_set_verbosity=<comp>,<id>,<verbosity>,<phase>
+uvm_set_verbosity=<comp>,<id>,<verbosity>,time,<time>
+uvm_set_action=<comp>,<id>,<severity>,<action>
+uvm_set_severity=<comp>,<id>,<current_severity>,<new_severity>
```

| 场景                            | 写法                                                              |
| ------------------------------- | ----------------------------------------------------------------- |
| 只看 driver 的详细打印          | `+uvm_set_verbosity=uvm_test_top.env.agt.drv,_ALL_,UVM_DEBUG,run` |
| 某个已知的 error 先不让它停仿真 | `+uvm_set_action=uvm_test_top.env.scb,CMP,UVM_ERROR,UVM_DISPLAY`  |
| 把某类 warning 升级成 error     | `+uvm_set_severity=*,REG_PREDICT,UVM_WARNING,UVM_ERROR`           |

- `<comp>` 是组件的完整层次名，可以用 `*` 通配；`<id>` 写 `_ALL_` 表示所有消息 ID。
- action 可以用 `|` 组合，例如 `UVM_DISPLAY|UVM_COUNT`。去掉 `UVM_COUNT` 的 error 不再计入 `UVM_MAX_QUIT_COUNT`，也不计入最终的错误统计。**降级或屏蔽错误必须有记录和审批**，否则回归“全部通过”没有意义。

## 命令行 override 与配置

```text
+uvm_set_type_override=<req_type>,<override_type>[,<replace>]
+uvm_set_inst_override=<req_type>,<override_type>,<full_inst_path>
+uvm_set_config_int=<comp>,<field>,<value>
+uvm_set_config_string=<comp>,<field>,<value>
```

| 场景                     | 写法                                                                           |
| ------------------------ | ------------------------------------------------------------------------------ |
| 所有 driver 换成注错版本 | `+uvm_set_type_override=fifo_driver,fifo_err_driver`                           |
| 只替换一个实例           | `+uvm_set_inst_override=fifo_driver,fifo_err_driver,uvm_test_top.env.agt0.drv` |
| 改 sequence 的传输次数   | `+uvm_set_config_int=uvm_test_top.env.agt.sqr,num_trans,500`                   |

> [!warning] `+uvm_set_config_int` 的类型
> `+uvm_set_config_int` 以 `uvm_bitstream_t` 类型写入配置库（1800.2 参考实现 `uvm_root::m_process_config` 中调用的是 `uvm_config_int::set`，而 `uvm_config_int` 就是 `uvm_config_db#(uvm_bitstream_t)`）。代码里用 `uvm_config_db#(int)::get()` 读取时类型不匹配，**读不到值也不报错**。要么用 `uvm_config_db#(uvm_bitstream_t)::get()`（即 `uvm_config_int::get()`）读，要么让该字段通过 `` `uvm_field_int `` 自动配置。用 `+UVM_CONFIG_DB_TRACE` 可以看到每次 set 和 get 的路径与结果。

override 的工作原理见 [[知识卡片/UVM/31_factory注册_创建与override|factory 注册、创建与 override]]。

## 追踪开关

| 参数                     | 打印什么                                  | 什么时候用                                        |
| ------------------------ | ----------------------------------------- | ------------------------------------------------- |
| `+UVM_PHASE_TRACE`       | 每个 phase 的开始与结束                   | 仿真卡在某个 phase，不知道是哪一个                |
| `+UVM_OBJECTION_TRACE`   | 每次 raise / drop objection，以及当前计数 | 仿真不结束（有人没 drop）或提前结束（没人 raise） |
| `+UVM_CONFIG_DB_TRACE`   | 每次 config_db 的 set 与 get              | `get` 返回 0，怀疑路径、字段名或类型写错          |
| `+UVM_RESOURCE_DB_TRACE` | resource_db 的访问                        | 同上，底层用 resource_db 时                       |
| `+UVM_DUMP_CMDLINE_ARGS` | UVM 解析到的全部命令行参数                | 怀疑参数没传进去或拼写错误                        |
| `+UVM_NO_RELNOTES`       | 不打印 UVM 版本说明                       | 精简日志                                          |

追踪输出很长，建议只在复现单个失败时打开，并配合 `grep` 过滤。

## 自定义命令行参数

```systemverilog
int unsigned num_trans = 100;
if ($value$plusargs("NUM_TRANS=%d", num_trans))
  `uvm_info("CFG", $sformatf("num_trans = %0d", num_trans), UVM_LOW)

if ($test$plusargs("ERR_INJECT"))
  err_mode = 1;
```

运行时加 `+NUM_TRANS=500 +ERR_INJECT`。需要获取多个同名参数时用 `uvm_cmdline_processor::get_inst().get_arg_values()`。

## 代码里的调试函数

| 调用                                          | 作用                              | 放在哪里                           |
| --------------------------------------------- | --------------------------------- | ---------------------------------- |
| `uvm_top.print_topology();`                   | 打印组件树                        | test 的 `end_of_elaboration_phase` |
| `uvm_factory::get().print();`                 | 打印已注册类型和所有 override     | 同上，排查 override 没生效         |
| `uvm_top.check_config_usage();`               | 列出 set 了但从未被 get 的配置    | `report_phase`，排查配置路径写错   |
| `print_config(1);`                            | 打印本组件能看到的配置            | 任意组件                           |
| `phase.get_objection().display_objections();` | 打印当前各组件持有的 objection 数 | 排查仿真不结束                     |

## 常用组合

```bash
# 复现一个失败：固定种子 + 详细日志 + objection 追踪
./simv +UVM_TESTNAME=fifo_full_test +ntb_random_seed=73519 \
       +UVM_VERBOSITY=UVM_HIGH +UVM_OBJECTION_TRACE +UVM_MAX_QUIT_COUNT=1,NO

# 回归：精简日志 + 超时保护 + 错误上限
./simv +UVM_TESTNAME=fifo_rand_test +ntb_random_seed_automatic \
       +UVM_VERBOSITY=UVM_LOW +UVM_TIMEOUT=5000000,NO +UVM_MAX_QUIT_COUNT=10,NO +UVM_NO_RELNOTES
```

随机种子参数各仿真器不同，见 [[速查手册/仿真器命令速查|仿真器命令速查]]。

## 页面导航

- [[速查手册/仿真器命令速查|仿真器命令速查]]
- [[速查手册/仿真失败调试清单|仿真失败调试清单]]
- 相关笔记：[[知识卡片/UVM/11_report日志机制|report 日志机制]] · [[知识卡片/UVM/16_objection|objection]] · [[知识卡片/UVM/10_config_db|config_db]]
