// 异步 FIFO：格雷码指针 + 两级同步器。结构参考 Clifford Cummings,
// "Simulation and Synthesis Techniques for Asynchronous FIFO Design", SNUG 2002。
// 定义 BUG_BIN_SYNC 时，改为直接同步二进制指针（错误做法），用于对比。
module async_fifo #(parameter int AW = 3, parameter int DW = 8) (
  // 写时钟域
  input  logic          wclk, wrst_n, winc,
  input  logic [DW-1:0] wdata,
  output logic          wfull,
  // 读时钟域
  input  logic          rclk, rrst_n, rinc,
  output logic [DW-1:0] rdata,
  output logic          rempty
);
  localparam int DEPTH = 1 << AW;
  logic [DW-1:0] mem [0:DEPTH-1];

  logic [AW:0] wbin, wgray, rbin, rgray;        // 本域指针：二进制与格雷码
  logic [AW:0] wq2_rptr, rq2_wptr;              // 同步到对方时钟域之后的指针

  function automatic [AW:0] bin2gray(input [AW:0] b);
    bin2gray = b ^ (b >> 1);
  endfunction

  // ---------------- 写时钟域 ----------------
  wire [AW:0] wbin_next  = wbin + (winc && !wfull);
  wire [AW:0] wgray_next = bin2gray(wbin_next);

  always_ff @(posedge wclk or negedge wrst_n)
    if (!wrst_n) begin
      wbin  <= '0;
      wgray <= '0;
      wfull <= 1'b0;
    end else begin
      wbin  <= wbin_next;
      wgray <= wgray_next;
`ifdef BUG_BIN_SYNC
      wfull <= (wbin_next == {~wq2_rptr[AW], wq2_rptr[AW-1:0]});
`else
      // 格雷码下的满判断：最高两位相反，其余位相同
      wfull <= (wgray_next == {~wq2_rptr[AW:AW-1], wq2_rptr[AW-2:0]});
`endif
    end

  always_ff @(posedge wclk)
    if (winc && !wfull) mem[wbin[AW-1:0]] <= wdata;

  // ---------------- 读时钟域 ----------------
  wire [AW:0] rbin_next  = rbin + (rinc && !rempty);
  wire [AW:0] rgray_next = bin2gray(rbin_next);

  always_ff @(posedge rclk or negedge rrst_n)
    if (!rrst_n) begin
      rbin   <= '0;
      rgray  <= '0;
      rempty <= 1'b1;
    end else begin
      rbin   <= rbin_next;
      rgray  <= rgray_next;
`ifdef BUG_BIN_SYNC
      rempty <= (rbin_next == rq2_wptr);
`else
      rempty <= (rgray_next == rq2_wptr);
`endif
    end

  assign rdata = mem[rbin[AW-1:0]];

  // ---------------- 跨时钟域：只传指针 ----------------
`ifdef BUG_BIN_SYNC
  sync2 #(.WIDTH(AW+1)) u_r2w (.clk(wclk), .rst_n(wrst_n), .d(rbin),  .q(wq2_rptr));
  sync2 #(.WIDTH(AW+1)) u_w2r (.clk(rclk), .rst_n(rrst_n), .d(wbin),  .q(rq2_wptr));
`else
  sync2 #(.WIDTH(AW+1)) u_r2w (.clk(wclk), .rst_n(wrst_n), .d(rgray), .q(wq2_rptr));
  sync2 #(.WIDTH(AW+1)) u_w2r (.clk(rclk), .rst_n(rrst_n), .d(wgray), .q(rq2_wptr));
`endif
endmodule
