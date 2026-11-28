// 检查复位同步器：置位是异步的，释放与时钟上升沿对齐且延迟两拍
`timescale 1ns/1ps
module tb;
  logic clk = 0, arst_n = 0, rst_n_sync;
  always #5 clk = ~clk;                    // 上升沿在 5, 15, 25, 35 ... ns
  rst_sync u (.*);
  initial begin
    #23 arst_n = 1;                        // 在两个时钟沿之间释放
    @(posedge rst_n_sync);
    $display("外部复位 23.0 ns 释放，同步复位 %0.1f ns 释放", $realtime);
    #12.3 arst_n = 0;                      // 在两个时钟沿之间再次复位
    #0.1;
    $display("外部复位 %0.1f ns 拉低，%0.1f ns 时 rst_n_sync = %b", $realtime - 0.1, $realtime, rst_n_sync);
    #20 $finish;
  end
endmodule
