#!/usr/bin/env python3
"""把 SymbiYosys 生成的 VCD 反例打印成逐步表格，不开波形工具也能看。

用法：python3 vcd_table.py <trace.vcd> sig1 sig2 ...
"""
import re
import signal
import sys


def main():
    signal.signal(signal.SIGPIPE, signal.SIG_DFL)  # 允许接 head 等命令
    path, want = sys.argv[1], sys.argv[2:]
    ids, values, rows = {}, {}, []
    time = None
    with open(path) as f:
        for line in f:
            line = line.strip()
            m = re.match(r"\$var \S+ \d+ (\S+) (\S+)", line)
            if m and m.group(2) in want and m.group(1) not in ids:
                ids[m.group(1)] = m.group(2)
                continue
            if line.startswith("#"):
                if time is not None:
                    rows.append((time, dict(values)))
                time = int(line[1:])
                continue
            m = re.match(r"b([01xz]+) (\S+)", line)
            if m and m.group(2) in ids:
                values[ids[m.group(2)]] = m.group(1)
                continue
            m = re.match(r"([01xz])(\S+)", line)
            if m and m.group(2) in ids:
                values[ids[m.group(2)]] = m.group(1)
    if time is not None:
        rows.append((time, dict(values)))

    def fmt(v):
        return str(int(v, 2)) if v and set(v) <= {"0", "1"} else (v or "-")

    # smtbmc 每一步写两个时间点（时钟高、低），只保留时钟上升沿之后的值
    print("step  " + "  ".join(f"{s:>8}" for s in want))
    for i, (_, vals) in enumerate(rows[::2]):
        print(f"{i:>4}  " + "  ".join(f"{fmt(vals.get(s)):>8}" for s in want))


if __name__ == "__main__":
    main()
