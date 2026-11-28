// 异步 FIFO 随机测试：两个不相关的时钟，随机读写，scoreboard 检查数据和顺序。
// 激励在各自时钟的下降沿驱动和判定，和上升沿错开，结果不受仿真器调度顺序影响。
`timescale 1ns/1ps
module tb;
  localparam int AW = 3, DW = 8, DEPTH = 1 << AW;
  int N = 2000;                                   // 写入的数据个数，可用 +N= 修改

  logic          wclk = 0, rclk = 0, wrst_n = 0, rrst_n = 0;
  logic          winc = 0, rinc = 0;
  logic [DW-1:0] wdata = 0;
  logic [DW-1:0] rdata;
  logic          wfull, rempty;

  real wper = 10.0, rper = 7.3;                   // 默认写快读慢；可用 +WPER= +RPER= 修改
  int  wprob = 70, rprob = 70;                    // 每拍发起读写的概率（%）

  async_fifo #(.AW(AW), .DW(DW)) dut (.*);

  initial begin
    void'($value$plusargs("N=%d", N));
    void'($value$plusargs("WPER=%f", wper));
    void'($value$plusargs("RPER=%f", rper));
    void'($value$plusargs("WPROB=%d", wprob));
    void'($value$plusargs("RPROB=%d", rprob));
  end
  initial begin #1.3; forever #(wper/2) wclk = ~wclk; end
  initial begin #0.7; forever #(rper/2) rclk = ~rclk; end

  logic [DW-1:0] q[$];
  int written = 0, read = 0, errors = 0, full_seen = 0, empty_seen = 0;

  // ---------- CDC 检查：同步过去的指针不能“跑到”真实指针前面 ----------
  // 同步器有延迟，所以同步值只能落后于源指针，落后量不会超过 DEPTH。
  // 如果同步值领先源指针，说明多位信号在跨时钟域时被采成了一个从未出现过的值。
  int cdc_errors = 0;
  function automatic logic [AW:0] to_bin(input logic [AW:0] p);
`ifdef BUG_BIN_SYNC
    return p;                                     // 错误版本直接同步二进制
`else
    logic [AW:0] b;
    b[AW] = p[AW];
    for (int i = AW - 1; i >= 0; i--) b[i] = b[i+1] ^ p[i];
    return b;
`endif
  endfunction
  logic [AW:0] lag_w, lag_r;
  always @(negedge rclk) if (rrst_n) begin
    lag_w = dut.wbin - to_bin(dut.rq2_wptr);      // 读域看到的写指针落后多少
    if (lag_w > DEPTH) begin
      if (cdc_errors < 5) $display("[%0t] CDC 错误：读域同步到的写指针 %0d，真实写指针 %0d", $time, to_bin(dut.rq2_wptr), dut.wbin);
      cdc_errors++;
    end
  end
  always @(negedge wclk) if (wrst_n) begin
    lag_r = dut.rbin - to_bin(dut.wq2_rptr);      // 写域看到的读指针落后多少
    if (lag_r > DEPTH) begin
      if (cdc_errors < 5) $display("[%0t] CDC 错误：写域同步到的读指针 %0d，真实读指针 %0d", $time, to_bin(dut.wq2_rptr), dut.rbin);
      cdc_errors++;
    end
  end

  // 写时钟域：下降沿产生新激励，并按当前的 wfull 判定下一个上升沿是否真的写入
  initial begin
    repeat (3) @(negedge wclk);
    wrst_n = 1;
    while (written < N) begin
      @(negedge wclk);
      winc  = ($urandom_range(99) < wprob);
      wdata = $urandom;
      if (wfull) full_seen++;
      if (winc && !wfull) begin
        if (q.size() >= DEPTH) begin
          $display("[%0t] 错误：FIFO 已有 %0d 项仍接受写入", $time, q.size());
          errors++;
        end
        q.push_back(wdata);
        written++;
      end
    end
    @(negedge wclk) winc = 0;
  end

  // 读时钟域：同样在下降沿驱动 rinc；读数据在下降沿时已经稳定，直接检查
  initial begin
    repeat (3) @(negedge rclk);
    rrst_n = 1;
    while (read < N) begin
      @(negedge rclk);
      rinc = ($urandom_range(99) < rprob);
      if (rempty) empty_seen++;
      if (rinc && !rempty) begin
        if (q.size() == 0) begin
          $display("[%0t] 错误：FIFO 为空却读出数据 %h", $time, rdata);
          errors++;
        end else begin
          if (rdata !== q[0]) begin
            if (errors < 10) $display("[%0t] 错误：读出 %h，期望 %h", $time, rdata, q[0]);
            errors++;
          end
          void'(q.pop_front());
        end
        read++;
      end
    end
    @(negedge rclk) rinc = 0;
    $display("写入 %0d，读出 %0d，满 %0d 拍，空 %0d 拍，数据错误 %0d，CDC 错误 %0d",
             written, read, full_seen, empty_seen, errors, cdc_errors);
    if (errors == 0 && cdc_errors == 0) $display("PASS"); else $display("FAIL");
    $finish;
  end

  initial begin
    #2ms;
    $display("超时：写入 %0d，读出 %0d，错误 %0d，队列剩余 %0d", written, read, errors, q.size());
    $display("FAIL");
    $finish;
  end
endmodule
