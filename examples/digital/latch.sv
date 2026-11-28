// 组合逻辑没有覆盖所有分支，就会综合出锁存器
// 检查：yosys -p "read_verilog -sv latch.sv; proc" 2>&1 | grep -i latch
module dec_latch (input logic [1:0] sel, input logic [7:0] a, b, c, output logic [7:0] y);
  always @(*) begin
    case (sel)
      2'd0: y = a;
      2'd1: y = b;
      2'd2: y = c;
      // 缺少 sel == 3 的分支：y 要保持旧值，于是生成锁存器
    endcase
  end
endmodule

module dec_ok (input logic [1:0] sel, input logic [7:0] a, b, c, output logic [7:0] y);
  always @(*) begin
    y = '0;                    // 先给默认值，所有分支都有赋值
    case (sel)
      2'd0: y = a;
      2'd1: y = b;
      2'd2: y = c;
    endcase
  end
endmodule
