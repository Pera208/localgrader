#include <iostream>
#include <vector>
#include <string>

#include "queue.h"
#include "student.h"

static const char nl = '\n';
static const std::string LINE_BREAK = "-------------------------";

void test() {
    size_t n, q;
    std::cin >> n >> q;
    CP::queue<int> que;
    for (size_t i = 0; i < n; i++) {
        int x;
        std::cin >> x;
        que.push(x);
    }
    size_t limit = n;        // the queue can never be bigger than this
    bool broken = false;     // set when front_check leaves an impossible size
    while (q--) {
        int op;
        std::cin >> op;
        if (op == 1) {       // 1 x : push x
            int x;
            std::cin >> x;
            limit++;
            if (!broken) {
                que.push(x);
            }
        }
        else if (op == 2) {  // 2 : print the front, then pop
            if (!broken) {
                std::cout << que.front() << nl;
                que.pop();
            }
        }
        else {               // 3 m k : front_check(m, k), then print size, front, back
            size_t m, k;
            std::cin >> m >> k;
            if (!broken) {
                que.front_check(m, k);
                if (que.size() > limit) {
                    broken = true;
                    std::cout << "BROKEN" << nl;
                }
                else {
                    std::cout << que.size();
                    if (!que.empty()) {
                        std::cout << ' ' << que.front() << ' ' << que.back();
                    }
                    std::cout << nl;
                }
            }
        }
    }
    if (!broken) {
        std::cout << que.size() << nl;
        bool first = true;
        while (!que.empty()) {
            std::cout << (first ? "" : " ") << que.front();
            que.pop();
            first = false;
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
