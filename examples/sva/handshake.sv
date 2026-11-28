// 最小可运行例子：valid/ready 握手的三条协议规则
// 运行：verilator --binary --assert --timing -Wno-fatal handshake.sv -o handshake && ./obj_dir/handshake +verilator+error+limit+10
module tb;
  logic       clk = 0, rst_n = 0;
  logic       valid = 0, ready = 0;
  logic [7:0] data  = '0;
  always #5 clk = ~clk;

  // 规则 1：valid 拉高后，在 ready 到来前不能撤销
  a_valid_hold: assert property (@(posedge clk) disable iff (!rst_n)
    valid && !ready |=> valid)
    else $error("[%0t] a_valid_hold: valid 在 ready 之前撤销", $time);

  // 规则 2：等待期间 data 必须保持稳定
  a_data_stable: assert property (@(posedge clk) disable iff (!rst_n)
    valid && !ready |=> $stable(data))
    else $error("[%0t] a_data_stable: data 在等待期间变化", $time);

  // 规则 3：复位释放后的第一个时钟沿，valid 必须为 0
  a_reset_valid: assert property (@(posedge clk)
    rst_n && !$past(rst_n) |-> !valid)
    else $error("[%0t] a_reset_valid: 复位释放时 valid 不为 0", $time);

  // 记录真正握手成功的次数，相当于一个手写的 cover
  int hs_cnt = 0;
  always @(posedge clk) if (rst_n && valid && ready) hs_cnt++;

  // 激励在下降沿驱动，和断言的上升沿采样错开
  task automatic send(input logic [7:0] d, input int wait_cycles, input bit bug);
    valid <= 1; data <= d;
    repeat (wait_cycles) begin
      @(negedge clk);
      if (bug) data <= d + 1;      // 故意违反规则 2
    end
    ready <= 1;
    @(negedge clk);
    valid <= 0; ready <= 0;
  endtask

  initial begin
    repeat (2) @(negedge clk);
    rst_n <= 1;
    @(negedge clk);
    send(8'hA5, 2, 0);             // 合法：等 2 拍后握手
    send(8'h3C, 0, 0);             // 合法：同拍握手
    send(8'h77, 2, 1);             // 非法：等待期间改 data
    repeat (2) @(negedge clk);
    $display("handshakes = %0d", hs_cnt);
    $finish;
  end
endmodule
