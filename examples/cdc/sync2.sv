// 两级触发器同步器，WIDTH 位并行。
//
// 仿真时定义 CDC_JITTER，模拟亚稳态：某一位如果在采样沿之前 SETUP_WIN 以内刚刚变化，
// 第一级触发器随机采到旧值或新值（亚稳态最终随机落到 0 或 1）；
// 早就稳定的位总是采到新值。各位之间互相独立。
`timescale 1ns/1ps
module sync2 #(parameter int WIDTH = 1, parameter real SETUP_WIN = 1.0) (
  input  logic             clk, rst_n,
  input  logic [WIDTH-1:0] d,        // 来自另一个时钟域
  output logic [WIDTH-1:0] q
);
  logic [WIDTH-1:0] meta;

`ifdef CDC_JITTER
  real t_change [WIDTH];
  logic [WIDTH-1:0] d_last = '0;
  initial foreach (t_change[i]) t_change[i] = -1.0e9;
  always @(d) begin
    for (int i = 0; i < WIDTH; i++)
      if (d[i] !== d_last[i]) t_change[i] = $realtime;
    d_last = d;
  end
`endif

  always_ff @(posedge clk or negedge rst_n)
    if (!rst_n) begin
      meta <= '0;
      q    <= '0;
    end else begin
`ifdef CDC_JITTER
      for (int i = 0; i < WIDTH; i++)
        if ($realtime - t_change[i] < SETUP_WIN && $urandom_range(1))
          meta[i] <= ~d[i];          // 刚变化的位：这一拍采到旧值
        else
          meta[i] <= d[i];
`else
      meta <= d;
`endif
      q <= meta;
    end
endmodule
