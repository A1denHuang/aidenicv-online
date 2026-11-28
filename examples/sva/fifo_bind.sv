// 运行：verilator --binary --assert --timing -Wno-fatal fifo_bind.sv -o fifo_bind && ./obj_dir/fifo_bind
module fifo #(parameter DEPTH = 4) (
  input  logic clk, rst_n, push, pop,
  output logic full, empty
);
  logic [$clog2(DEPTH):0] cnt;
  always_ff @(posedge clk or negedge rst_n)
    if (!rst_n) cnt <= '0;
    else cnt <= cnt + (push && !full) - (pop && !empty);
  assign full  = (cnt == DEPTH);
  assign empty = (cnt == 0);
endmodule

// 检查器单独成文件，用 bind 挂到 RTL 上，不修改设计代码
module fifo_sva #(parameter DEPTH = 4) (
  input logic clk, rst_n, push, pop, full, empty,
  input logic [$clog2(DEPTH):0] cnt
);
  property p_no_x(sig);
    @(posedge clk) disable iff (!rst_n) !$isunknown(sig);
  endproperty
  a_full_no_x:  assert property (p_no_x(full));
  a_empty_no_x: assert property (p_no_x(empty));
  a_not_both:   assert property (@(posedge clk) disable iff (!rst_n) !(full && empty));
  a_cnt_range:  assert property (@(posedge clk) disable iff (!rst_n) cnt <= DEPTH);
  a_push_full:  assert property (@(posedge clk) disable iff (!rst_n)
                  full && push && !pop |=> full && $stable(cnt))
    else $error("[%0t] 满时写入改变了 cnt", $time);
  // 即时断言：组合逻辑的一致性
  always_comb if (rst_n) a_empty_def: assert (empty == (cnt == 0));
endmodule

bind fifo fifo_sva #(.DEPTH(DEPTH)) u_sva (.*);

module tb;
  logic clk = 0, rst_n = 0, push = 0, pop = 0, full, empty;
  always #5 clk = ~clk;
  fifo #(.DEPTH(4)) dut (.*);
  // 激励在下降沿驱动，和断言的上升沿采样错开
  initial begin
    repeat (2) @(negedge clk); rst_n <= 1;
    repeat (6) begin @(negedge clk); push <= 1; end   // 写满后继续写
    @(negedge clk); push <= 0;
    repeat (5) begin @(negedge clk); pop <= 1; end    // 读空后继续读
    @(negedge clk); pop <= 0;
    @(negedge clk);
    $display("full=%0b empty=%0b, 全部断言通过", full, empty);
    $finish;
  end
endmodule
