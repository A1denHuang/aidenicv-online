// 脉冲同步器（toggle 型）：把源时钟域的单拍脉冲安全送到目的时钟域。
// 源域每来一个脉冲翻转一次 toggle 电平；目的域同步这个电平，检测到边沿就输出一拍脉冲。
// 约束：相邻两个源脉冲的间隔必须大于目的时钟周期，否则 toggle 电平翻转两次，目的域看不到变化。
// 工程上一般要求至少 2 到 3 个目的时钟周期，为亚稳态多等一拍留出余量。
`timescale 1ns/1ps
module pulse_sync (
  input  logic src_clk, src_rst_n, src_pulse,
  input  logic dst_clk, dst_rst_n,
  output logic dst_pulse
);
  logic src_toggle;
  always_ff @(posedge src_clk or negedge src_rst_n)
    if (!src_rst_n)     src_toggle <= 1'b0;
    else if (src_pulse) src_toggle <= ~src_toggle;

  logic dst_sync, dst_sync_d;
  sync2 #(.WIDTH(1)) u_sync (.clk(dst_clk), .rst_n(dst_rst_n), .d(src_toggle), .q(dst_sync));

  always_ff @(posedge dst_clk or negedge dst_rst_n)
    if (!dst_rst_n) dst_sync_d <= 1'b0;
    else            dst_sync_d <= dst_sync;

  assign dst_pulse = dst_sync ^ dst_sync_d;
endmodule
