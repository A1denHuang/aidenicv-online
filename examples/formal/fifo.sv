// 例 3：形式验证同步 FIFO。证明标志正确、不溢出、数据按顺序原样输出
module fifo #(parameter int AW = 2, parameter int DW = 8) (
  input  logic          clk, rst,
  input  logic          push, pop,
  input  logic [DW-1:0] wdata,
  output logic [DW-1:0] rdata,
  output logic          full, empty
);
  localparam int DEPTH = 1 << AW;
  logic [DW-1:0] mem [DEPTH];
  logic [AW:0]   wptr, rptr;              // 多一位，用来区分空和满

`ifdef BUG_OVERFLOW
  wire do_push = push;                     // 缺陷：满了仍然写入
`else
  wire do_push = push && !full;
`endif
  wire do_pop  = pop && !empty;

  always_ff @(posedge clk) begin
    if (rst) begin
      wptr <= '0;
      rptr <= '0;
    end else begin
      if (do_push) begin
        mem[wptr[AW-1:0]] <= wdata;
        wptr <= wptr + 1'b1;
      end
      if (do_pop) rptr <= rptr + 1'b1;
    end
  end

  assign rdata = mem[rptr[AW-1:0]];        // 首字直出（first-word fall-through）
  assign empty = (wptr == rptr);
  assign full  = (wptr[AW] != rptr[AW]) && (wptr[AW-1:0] == rptr[AW-1:0]);

`ifdef FORMAL
  logic past_valid = 1'b0;
  always_ff @(posedge clk) past_valid <= 1'b1;
  always_comb if (!past_valid) assume (rst);

  // ---------- 1. 计数与标志 ----------
  wire [AW:0] f_count = wptr - rptr;
  always_comb if (past_valid) begin
    a_count_range: assert (f_count <= DEPTH);
    a_full_def:    assert (full  == (f_count == DEPTH));
    a_empty_def:   assert (empty == (f_count == 0));
  end

  // ---------- 2. 数据完整性：跟踪任意一个位置 ----------
  // f_ptr 是求解器任选、之后不变的指针值。证明了“这一个位置”的数据正确，
  // 就等于证明了所有位置，因为 f_ptr 可以取任何值
  (* anyconst *) logic [AW:0]   f_ptr;
  logic                         f_valid;  // f_ptr 位置已写入、还没读出
  logic [DW-1:0]                f_data;   // 写入 f_ptr 位置的数据

  always_ff @(posedge clk)
    if (rst) f_valid <= 1'b0;
    else begin
      if (do_push && wptr == f_ptr) begin
        f_valid <= 1'b1;
        f_data  <= wdata;
      end
      if (do_pop && rptr == f_ptr) f_valid <= 1'b0;
    end

  // f_ptr 是否落在 [rptr, wptr) 之间，即这一项当前还在 FIFO 里
  wire f_in_fifo = (f_ptr - rptr) < f_count;

  always_comb if (past_valid && !rst) begin
    // 读出 f_ptr 位置时，数据必须等于当初写入的数据
    if (!empty && rptr == f_ptr && f_valid) a_data: assert (rdata == f_data);
    // 辅助断言：让归纳证明成立。跟踪标志与指针区间一致，存储内容未被改写
    a_valid_iff_in: assert (f_valid == f_in_fifo);
    if (f_valid) a_mem_hold: assert (mem[f_ptr[AW-1:0]] == f_data);
  end

  // ---------- 3. 覆盖：确认这些场景真的能发生 ----------
  always_ff @(posedge clk) if (past_valid && !$past(rst)) begin
    c_full:          cover (full);
    c_full_then_pop: cover ($past(full) && $past(pop) && !full);
    c_wrap:          cover (rptr == DEPTH + 1);     // 读指针已经回绕一圈
  end
`endif
endmodule
