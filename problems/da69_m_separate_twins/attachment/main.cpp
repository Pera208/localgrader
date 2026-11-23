#include <iostream>
#include <string>

#include "vector.h"
#include "student.h"

static const char nl = '\n';
static const std::string LINE_BREAK = "-------------------------";

void test() {
    size_t n, q;
    std::cin >> n >> q;
    CP::vector<int> v;
    for (size_t i = 0; i < n; i++) {
        int x;
        std::cin >> x;
        v.push_back(x);
    }
    bool broken = false;     // set when separate leaves an impossible size
    while (q--) {
        int op;
        std::cin >> op;
        if (op == 1) {       // 1 x : push_back(x)
            int x;
            std::cin >> x;
            if (!broken) {
                v.push_back(x);
            }
        }
        else if (op == 3) {  // 3 k : resize(k), k <= size(), makes the vector smaller
            size_t k;
            std::cin >> k;
            if (!broken) {
                v.resize(k);
            }
        }
        else {               // 2 f : separate(f), then print the size
            int f;
            std::cin >> f;
            if (!broken) {
                size_t old = v.size();
                v.separate(f);
                if (v.size() > v.capacity() || v.size() < old || v.size() > 2 * old) {
                    broken = true;
                    std::cout << "BROKEN" << nl;
                }
                else {
                    std::cout << v.size() << nl;
                }
            }
        }
    }
    if (!broken) {
        std::cout << v.size() << nl;
        for (size_t i = 0; i < v.size(); i++) {
            std::cout << (i ? " " : "") << v[i];
        }
        std::cout << nl;
    }
    std::cout << LINE_BREAK << nl;
}

signed main() {
    std::ios_base::sync_with_stdio(0);
    std::cin.tie(0);

    int T;
    std::cin >> T;
    while (T--) {
        test();
    }
}
