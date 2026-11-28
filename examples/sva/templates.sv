// SVA 常用模板：正向激励全部通过；加 +define+BUG_<名称> 可注入对应缺陷
// 运行：verilator --binary --assert --timing -Wno-fatal templates.sv -o t && ./obj_dir/t +verilator+error+limit+100
module sva_templates #(parameter int TIMEOUT = 8) (
  input logic       clk, rst_n,
  input logic       req, ack,          // 请求 / 应答
  input logic [3:0] state,             // 独热编码状态机
  input logic [3:0] gray,              // 格雷码计数器
  input logic       pulse,             // 单拍脉冲
  input logic [3:0] req_v, gnt_v,      // 仲裁器请求 / 授权
  input logic       valid,
  input logic [7:0] data
);
  localparam logic [3:0] IDLE = 4'b0001, BUSY = 4'b0010, DONE = 4'b0100, ERR = 4'b1000;

  // T3 超时 + T4 不能凭空应答：需要计数的规则，用辅助逻辑 + always_ff 里的即时断言。
  // always_ff 中读到的是本拍更新前的值，结果不依赖仿真器对并发断言的采样实现。
  int unsigned wait_cnt, outstanding;
  always_ff @(posedge clk or negedge rst_n)
    if (!rst_n) begin
      wait_cnt    <= 0;
      outstanding <= 0;
    end else begin
      a_timeout: assert (wait_cnt < TIMEOUT)
        else $error("[%0t] T3 a_timeout: 已等待 %0d 拍仍无 ack", $time, wait_cnt);
      a_no_orphan_ack: assert (!ack || outstanding != 0 || req)
        else $error("[%0t] T4 a_no_orphan_ack: 没有未完成的请求却收到 ack", $time);
      outstanding <= outstanding + (req ? 1 : 0) - ((ack && (outstanding != 0 || req)) ? 1 : 0);
      if (ack)                                 wait_cnt <= 0;
      else if (req || outstanding != 0)        wait_cnt <= wait_cnt + 1;
    end

  // T5 状态机：独热 + 合法跳转
  a_fsm_onehot: assert property (@(posedge clk) disable iff (!rst_n) $onehot(state))
    else $error("[%0t] T5 a_fsm_onehot: state=%b 不是独热码", $time, state);
  a_fsm_idle_next: assert property (@(posedge clk) disable iff (!rst_n)
    state == IDLE |=> (state == IDLE || state == BUSY))
    else $error("[%0t] T5 a_fsm_idle_next: IDLE 之后出现非法状态 %b", $time, state);

  // T6 格雷码：相邻两拍最多变一位
  a_gray: assert property (@(posedge clk) disable iff (!rst_n)
    !$past(rst_n) || $countones(gray ^ $past(gray)) <= 1)
    else $error("[%0t] T6 a_gray: %b -> %b 变化超过一位", $time, $past(gray), gray);

  // T7 单拍脉冲
  a_pulse: assert property (@(posedge clk) disable iff (!rst_n) pulse |=> !pulse)
    else $error("[%0t] T7 a_pulse: pulse 持续超过 1 拍", $time);

  // T8 仲裁：授权互斥，且只授给有请求的一方
  a_gnt_mutex: assert property (@(posedge clk) disable iff (!rst_n) $onehot0(gnt_v))
    else $error("[%0t] T8 a_gnt_mutex: gnt=%b 同时授权多方", $time, gnt_v);
  a_gnt_has_req: assert property (@(posedge clk) disable iff (!rst_n) (gnt_v & ~req_v) == '0)
    else $error("[%0t] T8 a_gnt_has_req: gnt=%b 授给了没有请求的一方 req=%b", $time, gnt_v, req_v);

  // T9 复位值：复位释放后的第一拍
  a_reset_val: assert property (@(posedge clk)
    rst_n && !$past(rst_n) |-> state == IDLE && !valid)
    else $error("[%0t] T9 a_reset_val: 复位后 state=%b valid=%b", $time, state, valid);

  // T10 有效时无 X
  a_no_x: assert property (@(posedge clk) disable iff (!rst_n) valid |-> !$isunknown(data))
    else $error("[%0t] T10 a_no_x: valid 为高时 data=%h 含 X/Z", $time, data);
endmodule

module tb;
  logic clk = 0, rst_n = 0;
  logic req = 0, ack = 0, pulse = 0, valid = 0;
  logic [3:0] state = 4'b0001, gray = 0, req_v = 0, gnt_v = 0;
  logic [7:0] data = 0;
  always #5 clk = ~clk;

  sva_templates u_chk (.*);

  // 激励在下降沿驱动，和上升沿的采样错开，结果不受仿真器调度顺序影响
  task automatic tick(int n = 1); repeat (n) @(negedge clk); endtask

  initial begin
    tick(2); rst_n <= 1; tick();
    // 请求-应答：3 拍后应答
    req <= 1; tick(); req <= 0; tick(2); ack <= 1; tick(); ack <= 0;
`ifdef BUG_TIMEOUT
    req <= 1; tick(); req <= 0; tick(10); ack <= 1; tick(); ack <= 0;
`endif
`ifdef BUG_ORPHAN
    ack <= 1; tick(); ack <= 0;
`endif
    // 状态机 IDLE -> BUSY -> DONE -> IDLE
    state <= 4'b0010; tick(); state <= 4'b0100; tick(); state <= 4'b0001; tick();
`ifdef BUG_FSM
    state <= 4'b0100; tick(); state <= 4'b0001; tick();   // IDLE 直接跳 DONE
`endif
    // 格雷码 0,1,3,2,6
    foreach (gray_seq[i]) begin gray <= gray_seq[i]; tick(); end
`ifdef BUG_GRAY
    gray <= 4'b0101; tick();                              // 从 0110 跳到 0101：两位变化
`endif
    // 单拍脉冲
    pulse <= 1; tick(); pulse <= 0; tick();
`ifdef BUG_PULSE
    pulse <= 1; tick(2); pulse <= 0; tick();
`endif
    // 仲裁
    req_v <= 4'b0101; tick(); gnt_v <= 4'b0001; tick(); gnt_v <= 4'b0100; tick(); gnt_v <= 0; req_v <= 0; tick();
`ifdef BUG_GNT
    req_v <= 4'b0011; gnt_v <= 4'b0011; tick(); gnt_v <= 4'b1000; tick(); gnt_v <= 0; req_v <= 0; tick();
`endif
    // 有效数据
    valid <= 1; data <= 8'h5A; tick(); valid <= 0; data <= 'x; tick();
`ifdef BUG_X
    valid <= 1; tick(); valid <= 0; tick();
`endif
    tick(2);
    $display("仿真结束");
    $finish;
  end
  logic [3:0] gray_seq [5] = '{4'b0000, 4'b0001, 4'b0011, 4'b0010, 4'b0110};
endmodule
