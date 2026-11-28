// 例 2：k-induction 为什么会失败，以及怎样用辅助断言修好
// 8 位寄存器，但只在 0..9 之间计数。要证明：cnt 永远不会等于 200
module induction (
  input  logic       clk, rst, en,
  output logic [7:0] cnt
);
  always_ff @(posedge clk)
    if (rst)     cnt <= 8'd0;
    else if (en) cnt <= (cnt == 8'd9) ? 8'd0 : cnt + 8'd1;

`ifdef FORMAL
  logic past_valid = 1'b0;
  always_ff @(posedge clk) past_valid <= 1'b1;
  always_comb if (!past_valid) assume (rst);

  always_ff @(posedge clk)
    if (past_valid && !$past(rst)) a_not_200: assert (cnt != 8'd200);

`ifdef HELPER
  // 辅助断言：把可达状态描述清楚。它本身可以被归纳证明，
  // 有了它，归纳步就不会从 cnt = 180 这类不可达状态出发
  always_ff @(posedge clk)
    if (past_valid && !$past(rst)) a_helper: assert (cnt <= 8'd9);
`endif
`endif
endmodule
