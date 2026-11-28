// 复位同步器：异步置位、同步释放。
// 外部复位一拉低，rst_n_sync 立即拉低（不等时钟）；外部复位释放后，经过两个时钟沿才释放，
// 释放时刻与本域时钟对齐，避免复位释放落在触发器的恢复/移除时间窗口内。
`timescale 1ns/1ps
module rst_sync (
  input  logic clk,
  input  logic arst_n,       // 异步复位输入，低有效
  output logic rst_n_sync    // 给本时钟域使用的复位
);
  logic meta;
  always_ff @(posedge clk or negedge arst_n)
    if (!arst_n) {rst_n_sync, meta} <= 2'b00;
    else         {rst_n_sync, meta} <= {meta, 1'b1};
endmodule
