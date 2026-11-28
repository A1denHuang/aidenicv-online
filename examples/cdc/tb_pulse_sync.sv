// 快时钟域（2 ns）向慢时钟域（7 ns）发送单拍脉冲。
// 对比：直接用两级同步器同步脉冲（会丢）与 toggle 型脉冲同步器（不丢）。
`timescale 1ns/1ps
module tb;
  logic fclk = 0, sclk = 0, rst_n = 0, pulse = 0;
  always #1.0 fclk = ~fclk;
  initial begin #0.3; forever #3.5 sclk = ~sclk; end

  // 错误做法：直接同步单拍脉冲
  logic naive_q, naive_d;
  sync2 #(.WIDTH(1)) u_naive (.clk(sclk), .rst_n(rst_n), .d(pulse), .q(naive_q));
  always_ff @(posedge sclk) naive_d <= naive_q;

  // 正确做法
  logic good_pulse;
  pulse_sync u_good (.src_clk(fclk), .src_rst_n(rst_n), .src_pulse(pulse),
                     .dst_clk(sclk), .dst_rst_n(rst_n), .dst_pulse(good_pulse));

  int sent = 0, naive_cnt = 0, good_cnt = 0;
  int min_gap = 12, max_gap = 20;                 // 脉冲间隔（快时钟拍数），可用 +MIN_GAP= +MAX_GAP= 修改
  initial begin
    void'($value$plusargs("MIN_GAP=%d", min_gap));
    void'($value$plusargs("MAX_GAP=%d", max_gap));
  end
  always @(posedge sclk) if (rst_n) begin
    if (naive_q && !naive_d) naive_cnt++;   // 直接同步：统计上升沿个数
    if (good_pulse) good_cnt++;
  end

  initial begin
    repeat (4) @(negedge fclk); rst_n = 1;
    repeat (200) begin
      // 默认每 13 到 21 个快时钟发一个脉冲，即间隔 26 到 42 ns，大于 3 个慢时钟周期（21 ns）
      repeat ($urandom_range(max_gap, min_gap)) @(negedge fclk);
      pulse = 1; @(negedge fclk); pulse = 0;
      sent++;
    end
    repeat (20) @(negedge fclk);
    #50;
    $display("发送 %0d 个脉冲：直接同步收到 %0d 个，脉冲同步器收到 %0d 个", sent, naive_cnt, good_cnt);
    if (good_cnt == sent) $display("PASS"); else $display("FAIL");
    $finish;
  end
endmodule
