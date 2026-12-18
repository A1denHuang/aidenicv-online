---
title: UVM 自测题库 · 12 题
description: UVM 核心机制、Phase 与 Objection、TLM、Sequence 与 RAL 的高频问答自测
date: 2026-12-18
updated: 2026-12-18
tags: [UVM, 自测题库, 面试]
draft: false
---

覆盖 UVM 核心机制、Phase 执行顺序、TLM 通信、Sequence 机制及 RAL 寄存器模型等高频考点，共 12 道问答题，由本站编写。建议先独立思考，再核对参考答案。

## 互动刷题

<div id="dv-quiz-app" data-bank="uvm"><p>正在加载题库。未启用脚本时，可直接阅读下方题目并展开参考答案。</p></div>

[[学习笔记/UVM/index|返回 UVM 学习笔记]] · [[学习笔记/SystemVerilog/自测题库/index|SV 自测题库]]

## 全部题目

<span id="u1"></span>

### U1 · `uvm_component` 与 `uvm_object` 的本质区别是什么？

**本站原题 · U1** · 题型：问答 · 分类：核心概念与机制 · 难度：基础

配套笔记：[[学习笔记/UVM/03-组件层次与config_db配置|组件层次与 config_db 配置]]

<details>
<summary>展开参考答案 · U1</summary>

- **生命周期与层次结构**：`uvm_component` 具有静态生命周期（在 `build_phase` 构建，贯穿整个仿真），且位于 UVM 层次结构树（Component Hierarchy）中，有 `parent` 和 `child` 的概念；`uvm_object` 是动态创建的（如 transaction、sequence），没有层次结构概念，随时创建随时销毁。
- **Phase 机制**：只有 `uvm_component` 才能参与 UVM 的 Phase 自动调度机制，`uvm_object` 没有 phase。
- **`create()` 参数**：使用 Factory 创建时，`uvm_component::type_id::create("name", parent)` 需要两个参数；`uvm_object::type_id::create("name")` 只需要一个参数。

</details>

<hr class="sv-question-divider" />

<span id="u2"></span>

### U2 · 简述 UVM Factory 机制的作用，以及 `set_type_override` 和 `set_inst_override` 的区别。

**本站原题 · U2** · 题型：问答 · 分类：核心概念与机制 · 难度：面试高频

配套笔记：[[学习笔记/UVM/08-Factory注册与类型覆盖|Factory 注册与类型覆盖]]

<details>
<summary>展开参考答案 · U2</summary>

- **作用**：Factory（工厂）机制实现了**多态性**和**代码解耦**。它允许用户在不修改原有验证环境源码的情况下，通过“重载（override）”将基类对象或组件替换为派生类对象或组件。
- **前提条件**：类必须通过 `` `uvm_component_utils `` 或 `` `uvm_object_utils `` 注册到工厂，且实例化时必须使用 `type_id::create()` 而非 `new()`。
- **区别**：
  - `set_type_override`（类型重载）：替换环境中**所有**该基类的实例。
  - `set_inst_override`（实例重载）：只替换指定层次路径（`inst_path`）下的该基类实例，**优先级高于** `set_type_override`。

</details>

<hr class="sv-question-divider" />

<span id="u3"></span>

### U3 · `uvm_config_db` 的 `set` 和 `get` 中，路径匹配遵循什么原则？如果在 `build_phase` 中调用，需要注意什么？

**本站原题 · U3** · 题型：问答 · 分类：核心概念与机制 · 难度：进阶

配套笔记：[[学习笔记/UVM/03-组件层次与config_db配置|组件层次与 config_db 配置]]

<details>
<summary>展开参考答案 · U3</summary>

- **路径拼接**：`set(cntxt, inst_name, field_name, value)` 的完整路径是 `{cntxt.get_full_name(), ".", inst_name}`。如果 `cntxt` 为 `null`（或 `uvm_root::get()`），则路径直接从 `uvm_test_top` 等顶层开始。
- **优先级原则**：在 `build_phase` 中（自顶向下执行），**更高层次**（如 `test`）的 `set` 优先级高于低层次（如 `env`）的 `set`；在同一层次中，**后执行**的 `set` 覆盖先执行的 `set`。
- **注意**：`uvm_config_db::set()` 必须在对应的 `get()` 之前执行；如果在 `connect_phase` 或之后进行 `set/get`，同层次同样是“后写覆盖先写”，但不再受自顶向下 build 顺序的保护。

</details>

<hr class="sv-question-divider" />

<span id="u4"></span>

### U4 · UVM 的 9 个主要 Phase 中，哪些是 `function`，哪些是 `task`？执行顺序分别是怎样的？

**本站原题 · U4** · 题型：问答 · 分类：Phase 机制与 Objection · 难度：面试高频

配套笔记：[[学习笔记/UVM/05-Phase调度与Objection控制|Phase 调度与 Objection 控制]]

<details>
<summary>展开参考答案 · U4</summary>

- **`build_phase`** (function)：**自顶向下**（Top-down），实例化组件。
- **`connect_phase`** (function)：**自底向上**（Bottom-up），连接 TLM 端口。
- **`end_of_elaboration_phase`** (function)：自底向上，打印拓扑结构等微调操作。
- **`start_of_simulation_phase`** (function)：自底向上，仿真开始前的最后准备。
- **`run_phase`** (task)：**并行执行**（所有组件的 `run_phase` 同时 fork 起来），唯一耗时的主 phase。
- **`extract_phase`** (function)：自底向上，收集仿真数据。
- **`check_phase`** (function)：自底向上，检查结果。
- **`report_phase`** (function)：自底向上，打印报告。
- **`final_phase`** (function)：**自顶向下**，清理工作。

> **补充**：`run_phase` 与 12 个动态运行子 phase（`pre_reset`, `reset`, `post_reset`, `pre_configure`, `configure`, `post_configure`, `pre_main`, `main`, `post_main`, `pre_shutdown`, `shutdown`, `post_shutdown`）是**并行**运行的。

</details>

<hr class="sv-question-divider" />

<span id="u5"></span>

### U5 · 如果在 `run_phase` 中没有组件调用 `raise_objection`，仿真会发生什么？如何优雅地处理 `drain_time`？

**本站原题 · U5** · 题型：问答 · 分类：Phase 机制与 Objection · 难度：进阶

配套笔记：[[学习笔记/UVM/05-Phase调度与Objection控制|Phase 调度与 Objection 控制]]

<details>
<summary>展开参考答案 · U5</summary>

- **现象**：仿真会在 0 时刻直接结束，立即进入 `extract_phase`（因为 objection 计数为 0）。
- **`drain_time` 作用**：当所有 objection 都被 drop 后，DUT 可能还有数据在流水线中传输，尚未到达 monitor。此时可以使用 `phase.phase_done.set_drain_time(this, 100ns);`（UVM 1.2 中更推荐 `phase.get_objection().set_drain_time(this, 100ns);`）（通常在 `main_phase` 或 `run_phase` 开头设置），让仿真在最后一个 objection 撤销后再延迟一段时间才真正结束。

</details>

<hr class="sv-question-divider" />

<span id="u6"></span>

### U6 · `uvm_analysis_port` 与 `uvm_blocking_put_port` 在连接上有何核心区别？

**本站原题 · U6** · 题型：问答 · 分类：TLM 通信与组件连接 · 难度：基础

配套笔记：[[学习笔记/UVM/04-TLM通信与端口连接|TLM 通信与端口连接]]

<details>
<summary>展开参考答案 · U6</summary>

- **`uvm_blocking_put_port`**：属于点对点（一对一）通信，**必须连接**一个 imp（或对应的 export 最终连到 imp），否则在 elaboration 结束时的连接检查会报 UVM_ERROR（连接数小于最小要求 1）。
- **`uvm_analysis_port`**：属于广播（一对多）通信，采用观察者模式。它可以连接 **0 个、1 个或多个** `uvm_analysis_imp`（或 `uvm_tlm_analysis_fifo`），即使不连接任何接收端也不会报错。

</details>

<hr class="sv-question-divider" />

<span id="u7"></span>

### U7 · `uvm_driver` 和 `uvm_sequencer` 之间的握手流程是怎样的？

**本站原题 · U7** · 题型：问答 · 分类：TLM 通信与组件连接 · 难度：面试高频

配套笔记：[[学习笔记/UVM/06-Sequence激励与Sequencer握手|Sequence 激励与 Sequencer 握手]]

<details>
<summary>展开参考答案 · U7</summary>

标准握手流程如下：

1.  **Driver 请求**：`seq_item_port.get_next_item(req);`（阻塞等待，直到 sequencer 有 item 准备好）。
2.  **Driver 驱动**：将 `req` 中的数据按照总线协议驱动到 DUT 接口（`vif`）。
3.  **Driver 响应**：`seq_item_port.item_done();`（通知 sequencer 和 sequence 当前 transaction 已处理完毕）。
    - _可选_：如果需要返回读数据或状态给 sequence，可以使用 `item_done(rsp)` 或 `put_response(rsp)`。
4.  **Sequence 侧对应**：`start_item(req)` -> 随机化 `req` -> `finish_item(req)`（`finish_item` 会阻塞，直到 driver 调用 `item_done()` 才会解除阻塞）。

</details>

<hr class="sv-question-divider" />

<span id="u8"></span>

### U8 · `p_sequencer` 和 `m_sequencer` 有什么区别？什么情况下必须使用 `p_sequencer`？

**本站原题 · U8** · 题型：问答 · 分类：Sequence 机制与进阶 · 难度：面试高频

配套笔记：[[学习笔记/UVM/06-Sequence激励与Sequencer握手|Sequence 激励与 Sequencer 握手]]

<details>
<summary>展开参考答案 · U8</summary>

- **`m_sequencer`**：是 `uvm_sequence_item` 中内置的基类句柄，类型为 `uvm_sequencer_base`。
- **`p_sequencer`**：通过宏 `` `uvm_declare_p_sequencer(my_sequencer) `` 声明，本质上是系统自动将 `m_sequencer` 进行 `$cast` 向下类型转换后得到的自定义 sequencer 句柄。
- **使用场景**：当 sequence 需要访问**自定义 sequencer 中的特定成员变量**（例如 virtual sequencer 中指向其他物理 sequencer 的句柄，或者通过 `config_db` 传递给 sequencer 的配置参数/DUT 接口信息）时，必须使用 `p_sequencer`。

</details>

<hr class="sv-question-divider" />

<span id="u9"></span>

### U9 · 简述 UVM 中 `virtual sequence` 和 `virtual sequencer` 的作用。

**本站原题 · U9** · 题型：问答 · 分类：Sequence 机制与进阶 · 难度：进阶

配套笔记：[[学习笔记/UVM/06-Sequence激励与Sequencer握手|Sequence 激励与 Sequencer 握手]]

<details>
<summary>展开参考答案 · U9</summary>

- **作用**：在复杂验证环境中，往往存在多个 agent（如 AHB、APB、AXI），各自有独立的 sequencer。为了协调多个接口之间的激励同步与顺序（例如：先通过 APB 配置寄存器，再通过 AXI 发送数据），需要一个顶层调度者。
- **实现**：
  - `virtual sequencer`：本身不连接任何 driver，也不产生 transaction，它只用来存放各个物理 sequencer 的**句柄**。
  - `virtual sequence`：挂载在 `virtual sequencer` 上，通过 `p_sequencer` 获取各个物理 sequencer 的句柄，并使用 `` `uvm_do_on `` 或 `seq.start(p_sequencer.xxx_sqr)` 来统一调度和同步各个子 sequence。

</details>

<hr class="sv-question-divider" />

<span id="u10"></span>

### U10 · `` `uvm_do `` 宏在底层展开后，实际执行了哪几个关键步骤？

**本站原题 · U10** · 题型：问答 · 分类：Sequence 机制与进阶 · 难度：进阶

配套笔记：[[学习笔记/UVM/06-Sequence激励与Sequencer握手|Sequence 激励与 Sequencer 握手]]

<details>
<summary>展开参考答案 · U10</summary>

以 `` `uvm_do_with(req, {addr == 32'h1000;}) `` 为例，底层等价于：

1.  `req = my_tx::type_id::create("req");`（通过工厂创建对象）
2.  `start_item(req);`（向 sequencer 申请发送权限，可能会阻塞等待仲裁）
3.  ``if (!req.randomize() with {addr == 32'h1000;}) `uvm_warning("RNDFLD", ...)``（随机化，支持内联约束；注意宏在随机化失败时只报 warning，不会停止仿真）
4.  `finish_item(req);`（将 req 发送给 driver，并阻塞等待 driver 的 `item_done()`）

</details>

<hr class="sv-question-divider" />

<span id="u11"></span>

### U11 · 在 UVM RAL（Register Abstraction Layer）中，前门访问（Frontdoor）和后门访问（Backdoor）有什么区别？

**本站原题 · U11** · 题型：问答 · 分类：寄存器模型（RAL） · 难度：基础

配套笔记：[[学习笔记/UVM/07-RAL寄存器模型与前后门访问|RAL 寄存器模型与前后门访问]]

<details>
<summary>展开参考答案 · U11</summary>

- **前门访问（Frontdoor）**：通过总线协议（如 APB/AXI）真实地驱动 DUT 引脚进行读写，**消耗仿真时间**。它依赖 `uvm_reg_adapter`（将 `uvm_reg_bus_op` 转换为总线 transaction）和对应的 sequencer/driver。前门访问同时验证了总线接口和寄存器逻辑的正确性。
- **后门访问（Backdoor）**：通过 DPI/VPI 直接访问 RTL 层次路径（`hdl_path`）中的寄存器信号，**不消耗仿真时间（0 时刻完成）**，绕过总线协议。通常用于在测试初始化时快速配置大量寄存器，或在测试结束时快速检查寄存器状态。

</details>

<hr class="sv-question-divider" />

<span id="u12"></span>

### U12 · 寄存器模型中的 `desired value`、`mirrored value` 和 `reset value` 有何区别？

**本站原题 · U12** · 题型：问答 · 分类：寄存器模型（RAL） · 难度：进阶

配套笔记：[[学习笔记/UVM/07-RAL寄存器模型与前后门访问|RAL 寄存器模型与前后门访问]]

<details>
<summary>展开参考答案 · U12</summary>

- **`reset value`**：寄存器在硬件复位后的默认初始值。
- **`desired value`（期望值）**：通过 `set()` 修改的值，仅保存在寄存器模型内部，尚未通过 `update()` 同步到 DUT 硬件中。
- **`mirrored value`（镜像值）**：寄存器模型中认为当前 **DUT 硬件实际应该持有的值**。在前门/后门 `write()`、`read()` 或开启 `predictor` 监测总线后，`mirrored value` 会随之更新。

</details>

<hr class="sv-question-divider" />
