// 例 1：模 10 计数器。演示 bmc / prove / cover 三种模式，以及“未初始化寄存器”对 cover 的影响
module counter (
  input  logic       clk, rst, en,
  output logic [3:0] cnt
);
  always_ff @(posedge clk)
    if (rst)     cnt <= 4'd0;
`ifdef BUG_WRAP
    else if (en) cnt <= (cnt == 4'd10) ? 4'd0 : cnt + 4'd1;   // 缺陷：多数了一个数
`else
    else if (en) cnt <= (cnt == 4'd9) ? 4'd0 : cnt + 4'd1;
`endif

`ifdef FORMAL
  // 形式工具中寄存器的初值是任意的。past_valid 标记“已经过了第一个时钟沿”
  logic past_valid = 1'b0;
  always_ff @(posedge clk) past_valid <= 1'b1;

  // 约束：第一拍必须复位
  always_comb if (!past_valid) assume (rst);

  // 性质：复位之后计数值不超过 9
  always_ff @(posedge clk)
    if (past_valid && !$past(rst)) a_range: assert (cnt <= 4'd9);

`ifdef NAIVE_COVER
  // 错误写法：没有排除初值，求解器直接让 cnt 的初值等于 9
  always_ff @(posedge clk) c_nine: cover (cnt == 4'd9);
`else
  // 正确写法：只统计复位之后真正数到 9 的情况
  always_ff @(posedge clk) if (past_valid && !$past(rst)) c_nine: cover (cnt == 4'd9);
`endif
`endif
endmodule
