// 组合逻辑与 X：if 和 ?: 对未知选择信号的不同处理，case 的匹配规则
// 运行：iverilog -g2012 -o xprop xprop.sv && vvp -n xprop
module tb;
  logic       sel;
  logic [3:0] a = 4'b1010, b = 4'b1001;
  logic [3:0] y_if, y_tern, y_case;

  always_comb begin
    if (sel) y_if = a;
    else     y_if = b;
  end
  assign y_tern = sel ? a : b;
  always_comb begin
    case (sel)
      1'b1:    y_case = a;
      1'b0:    y_case = b;
      default: y_case = 4'bxxxx;
    endcase
  end

  initial begin
    sel = 1'b1; #1 $display("sel=1 : if=%b  ?:=%b  case=%b", y_if, y_tern, y_case);
    sel = 1'b0; #1 $display("sel=0 : if=%b  ?:=%b  case=%b", y_if, y_tern, y_case);
    sel = 1'bx; #1 $display("sel=x : if=%b  ?:=%b  case=%b", y_if, y_tern, y_case);
    $finish;
  end
endmodule
