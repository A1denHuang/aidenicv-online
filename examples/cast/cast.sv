// 数据类型转换速查表的实测代码，配套 content/知识卡片/数据类型转换.md
// 运行：verilator --binary --timing -Wno-fatal cast.sv -o cast && ./obj_dir/cast
module tb;
  typedef enum logic [1:0] {IDLE, BUSY, DONE} state_e;
  state_e st;
  logic [7:0] u8;
  int i;
  real r;
  string s;
  byte unsigned bytes[4];
  logic [31:0] word;
  initial begin
    // 1. 静态转换：编译期，不检查
    u8 = 8'hF0;
    $display("signed'(u8)      = %0d", signed'(u8));          // -16
    $display("$signed(u8)      = %0d", $signed(u8));          // -16
    $display("u8 + 0 (无符号)   = %0d", u8 + 0);               // 240
    $display("8'(16'h1234)     = %h", 8'(16'h1234));          // 34 截断高位
    // 2. 实数与整数
    r = 2.5;
    $display("int'(2.5)        = %0d", int'(r));             // 3 四舍五入
    $display("int'(-2.5)       = %0d", int'(-2.5));           // -3 远离零
    $display("$rtoi(2.7)       = %0d", $rtoi(2.7));           // 2 截断
    // 3. 动态转换：运行期检查，失败返回 0
    i = 1;
    if ($cast(st, i)) $display("$cast(st, 1)     -> %s", st.name());
    i = 3;
    if (!$cast(st, i)) $display("$cast(st, 3)     -> 失败，3 不是合法枚举值");
    st = state_e'(3);                                        // 静态转换不检查
    $display("state_e'(3)      -> name=\"%s\"（越界，name 为空）", st.name());
    // 4. 流操作符：打包 / 拆包
    word = 32'hDEAD_BEEF;
    word = {<<8{word}};
    $display("{<<8{word}}      = %h（字节序反转）", word);
    // 5. 字符串
    s = "123";
    $display("\"123\".atoi()   = %0d", s.atoi());
    s = $sformatf("%0h", 255);
    $display("$sformatf(%%0h)   = %s", s);
    s.hextoa(16'hBEEF);
    $display("hextoa           = %s", s);
    $finish;
  end
endmodule
