// 同步 RAM：读延迟一拍，以及“同一地址同时读写”时的两种行为
// 运行：iverilog -g2012 -o ram ram.sv && vvp -n ram
module ram #(parameter bit WRITE_FIRST = 0) (
  input  logic       clk, we,
  input  logic [3:0] addr,
  input  logic [7:0] wdata,
  output logic [7:0] rdata
);
  logic [7:0] mem [0:15];
  always_ff @(posedge clk) begin
    if (we) mem[addr] <= wdata;
    if (WRITE_FIRST && we) rdata <= wdata;      // 写优先：读出本拍写入的新值
    else                   rdata <= mem[addr];  // 读优先：读出写入之前的旧值
  end
endmodule

module tb;
  logic clk = 0, we = 0;
  logic [3:0] addr = 0;
  logic [7:0] wdata = 0, rd_rf, rd_wf;
  always #5 clk = ~clk;
  ram #(.WRITE_FIRST(0)) u_rf (.clk, .we, .addr, .wdata, .rdata(rd_rf));
  ram #(.WRITE_FIRST(1)) u_wf (.clk, .we, .addr, .wdata, .rdata(rd_wf));

  initial begin
    // 第 1 拍：向地址 3 写 0x11
    @(negedge clk) begin we = 1; addr = 3; wdata = 8'h11; end
    // 第 2 拍：同一地址再写 0x22，同时读
    @(negedge clk) begin we = 1; addr = 3; wdata = 8'h22; end
    @(negedge clk) $display("同拍读写地址 3：读优先 rdata=%h，写优先 rdata=%h", rd_rf, rd_wf);
    // 第 3 拍：只读
    we = 0;
    @(negedge clk) $display("下一拍再读地址 3：读优先 rdata=%h，写优先 rdata=%h", rd_rf, rd_wf);
    // 读延迟：地址在第 N 拍给出，数据在第 N+1 拍的时钟沿之后才出现
    addr = 4;
    #1 $display("地址刚改成 4（未到时钟沿）：rdata=%h，仍是上一个地址的数据", rd_rf);
    @(negedge clk) $display("一个时钟沿之后：rdata=%h（地址 4 从未写过）", rd_rf);
    $finish;
  end
endmodule
