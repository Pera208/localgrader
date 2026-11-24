#include <iostream>
#include <vector>
#include <string>
#include <sstream>
#include <set>
#include "list.h"
#include "student.h"

using namespace std;

template <typename T>
void run_case(int mode, int n1, const vector<T>& v1, int n2, const vector<T>& v2) {
    CP::list<T> l1;
    CP::list<T> l2;

    for (const auto& x : v1) l1.push_back(x);
    for (const auto& x : v2) l2.push_back(x);

    // Collect original node payload addresses if pointer check enabled (mode >= 2)
    set<const void*> original_addrs;
    if (mode >= 2) {
        for (auto it = l1.begin(); it != l1.end(); ++it) {
            original_addrs.insert(&(*it));
        }
        for (auto it = l2.begin(); it != l2.end(); ++it) {
            original_addrs.insert(&(*it));
        }
    }

    l1.zigzag(l2);

    // Verify pointer preservation if mode >= 2 (prohibit new node allocations)
    if (mode >= 2) {
        for (auto it = l1.begin(); it != l1.end(); ++it) {
            if (original_addrs.find(&(*it)) == original_addrs.end()) {
                cout << "ILLEGAL_NEW_NODE_ALLOCATED\n";
                return;
            }
        }
        if (!l2.empty() || l2.size() != 0) {
            cout << "L2_NOT_EMPTY\n";
            return;
        }
    }

    l1.print();
}

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    string firstLine;
    if (!getline(cin, firstLine)) return 0;
    while (firstLine.empty() && getline(cin, firstLine)) {}

    stringstream ss(firstLine);
    int token1 = 0, token2 = 0, token3 = 0;
    int mode = 1;
    int n1 = 0, n2 = 0;

    ss >> token1;
    if (ss >> token2) {
        if (ss >> token3) {
            mode = token1;
            n1 = token2;
            n2 = token3;
        } else {
            mode = 1;
            n1 = token1;
            n2 = token2;
        }
    } else {
        mode = 1;
        n1 = token1;
        cin >> n2;
    }

    if (mode == 3) {
        // String type with strict pointer check
        vector<string> v1(n1), v2(n2);
        for (int i = 0; i < n1; i++) cin >> v1[i];
        for (int i = 0; i < n2; i++) cin >> v2[i];
        run_case<string>(mode, n1, v1, n2, v2);
    } else {
        // Int type (mode 1: relaxed, mode 2: strict pointer check)
        vector<int> v1(n1), v2(n2);
        for (int i = 0; i < n1; i++) cin >> v1[i];
        for (int i = 0; i < n2; i++) cin >> v2[i];
        run_case<int>(mode, n1, v1, n2, v2);
    }

    return 0;
}
