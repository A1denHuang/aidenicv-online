// 时序逻辑用阻塞赋值的后果：两级移位寄存器变成了一级
// 运行：iverilog -g2012 -o nba nba.sv && vvp -n nba
module tb;
  logic clk = 0, d = 0;
  logic q1_nb, q2_nb, q1_b, q2_b;
  always #5 clk = ~clk;

  always @(posedge clk) begin   // 正确：非阻塞赋值
    q1_nb <= d;
    q2_nb <= q1_nb;
  end

  always @(posedge clk) begin   // 错误：阻塞赋值，q2_b 拿到的是本拍刚更新的 q1_b
    q1_b = d;
    q2_b = q1_b;
  end

  initial begin
    @(negedge clk) d = 1;
    repeat (3) begin
      @(negedge clk);
      $display("[%0t] d=%b | 非阻塞: q1=%b q2=%b | 阻塞: q1=%b q2=%b", $time, d, q1_nb, q2_nb, q1_b, q2_b);
    end
    $finish;
  end
endmodule
