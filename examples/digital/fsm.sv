// 有限状态机：用“101”序列检测器对比 Moore 与 Mealy，并演示非法状态恢复
// 运行：iverilog -g2012 -o fsm fsm.sv && vvp -n fsm
module det101_moore (input logic clk, rst_n, din, output logic hit);
  typedef enum logic [1:0] {S0, S1, S10, S101} state_e;   // 已匹配的前缀
  state_e state, next;
  // 第一段：状态寄存器
  always_ff @(posedge clk or negedge rst_n)
    if (!rst_n) state <= S0;
    else        state <= next;
  // 第二段：次态逻辑
  always_comb begin
    case (state)
      S0:      if (din) next = S1; else next = S0;
      S1:      if (din) next = S1; else next = S10;
      S10:     if (din) next = S101; else next = S0;
      S101:    if (din) next = S1; else next = S10;   // 允许重叠：“101”的末尾 1 可以作为下一次的开头
      default: next = S0;
    endcase
  end
  // 第三段：输出只取决于状态（Moore）
  assign hit = (state == S101);
endmodule

module det101_mealy (input logic clk, rst_n, din, output logic hit);
  typedef enum logic [1:0] {S0, S1, S10, SBAD} state_e;  // SBAD：编码上存在但不该进入
  state_e state, next;
  always_ff @(posedge clk or negedge rst_n)
    if (!rst_n) state <= S0;
    else        state <= next;
  always_comb begin
    case (state)
      S0:      if (din) next = S1; else next = S0;
      S1:      if (din) next = S1; else next = S10;
      S10:     if (din) next = S1; else next = S0;
      default: next = S0;                 // 非法状态在下一拍回到 S0
    endcase
  end
  // 输出取决于状态和当前输入（Mealy）：比 Moore 早一拍
  assign hit = (state == S10) && din;
endmodule

module tb;
  logic clk = 0, rst_n = 0, din = 0;
  logic hit_moore, hit_mealy;
  always #5 clk = ~clk;
  det101_moore u_moore (.clk, .rst_n, .din, .hit(hit_moore));
  det101_mealy u_mealy (.clk, .rst_n, .din, .hit(hit_mealy));

  logic [0:11] pattern = 12'b0101_0110_1010;
  logic [2:0]  hist = '0;                 // 参考模型：最近三个输入
  int errors = 0;

  initial begin
    @(negedge clk) rst_n = 1;
    $display("拍  din  Mealy  Moore  参考(本拍输入后是否刚好凑成 101)");
    foreach (pattern[i]) begin
      din = pattern[i];
      #1;
      hist = {hist[1:0], din};
      $display("%2d   %b     %b      %b      %b", i, din, hit_mealy, hit_moore, hist == 3'b101);
      if (hit_mealy !== (hist == 3'b101)) errors++;
      @(negedge clk);
      // Moore 输出要等状态寄存之后，即下一拍才出现
    end
    // 非法状态恢复：直接把 Mealy 状态机改成 SBAD，看下一拍是否回到 S0
    u_mealy.state = u_mealy.SBAD;
    @(negedge clk);
    $display("注入非法状态后一拍：state=%s", u_mealy.state.name());
    $display("Mealy 与参考模型不一致次数：%0d", errors);
    $finish;
  end
endmodule
