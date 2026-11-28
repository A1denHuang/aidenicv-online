// 异步 FIFO 写时钟域的两条断言，用 bind 挂到 async_fifo 上（需要支持并发断言的仿真器，如 Verilator --assert、Questa）
// 运行：verilator --binary --timing --assert -Wno-fatal --top-module tb tb_async_fifo.sv async_fifo.sv sync2.sv async_fifo_sva.sv -o sim && ./obj_dir/sim +verilator+error+limit+100
module afifo_sva #(parameter int AW = 3) (input logic wclk, wrst_n, winc, wfull, input logic [AW:0] wgray, wbin);
  a_wgray: assert property (@(posedge wclk) disable iff (!wrst_n) $countones(wgray ^ $past(wgray)) <= 1)
    else $error("a_wgray: 格雷码写指针一拍内变化超过一位");
  a_no_overflow: assert property (@(posedge wclk) disable iff (!wrst_n) wfull && winc |=> $stable(wbin))
    else $error("a_no_overflow: 满时写入改变了写指针");
endmodule
bind async_fifo afifo_sva #(.AW(AW)) u_sva (.*);
