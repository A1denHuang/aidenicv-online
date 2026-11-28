// 数制与补码：有符号运算、溢出判断、符号扩展、混合运算的坑
// 运行：iverilog -g2012 -o arith arith.sv && vvp -n arith
module tb;
  logic signed [7:0] a, b, s;
  logic        [7:0] u;
  logic signed [8:0] wide;
  logic              ovf;
  initial begin
    // 1. 补码范围与溢出
    a = 8'sd100; b = 8'sd50;
    s = a + b;
    ovf = (a[7] == b[7]) && (s[7] != a[7]);          // 同号相加，结果符号变了就是溢出
    $display("100 + 50 (8 位有符号) = %0d，溢出=%b", s, ovf);
    wide = a + b;                                   // 结果多开一位就不会溢出
    $display("100 + 50 (9 位结果)   = %0d", wide);

    // 2. 符号扩展
    a = -8'sd3;
    $display("-3 的 8 位补码 = %b", a);
    $display("有符号扩展到 12 位 = %b", 12'(signed'(a)));
    $display("无符号扩展到 12 位 = %b", 12'(unsigned'(a)));

    // 3. 混合运算：只要有一个无符号操作数，整个表达式按无符号计算
    u = 8'd1;
    a = -8'sd1;
    $display("(-1 < 1u) = %b    // 两边都当作无符号：255 < 1", a < u);
    $display("(-1 < signed'(1u)) = %b", a < signed'(u));

    // 4. 右移：>> 逻辑右移补 0，>>> 对有符号数算术右移补符号位
    a = -8'sd8;
    $display("-8 >> 1 = %0d，-8 >>> 1 = %0d", $signed(a >> 1), a >>> 1);

    // 5. 最小负数取反仍是自己
    a = -8'sd128;
    $display("-(-128) (8 位) = %0d", -a);
    $finish;
  end
endmodule
