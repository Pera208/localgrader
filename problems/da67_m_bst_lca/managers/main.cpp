#include <iostream>
#include <vector>
#include <string>
#include <sstream>
#include "map_bst.h"
#include "student.h"

using namespace std;

// Mode 3: Custom comparator (even numbers first, then descending within parity)
struct CustomOrder {
    bool operator()(int a, int b) const {
        bool a_even = (a % 2 == 0);
        bool b_even = (b % 2 == 0);
        if (a_even != b_even) return a_even;
        return a > b;
    }
};

template <typename CompareT>
void run_case(int n, const vector<int>& vals, int a, int b) {
    CP::map_bst<int, int, CompareT> m;
    for (int x : vals) {
        m[x] = x;
    }
    auto itA = m.find(a);
    auto itB = m.find(b);
    auto ans = m.lca(itA, itB);
    cout << (*ans).first << "\n";
}

int main() {
    std::ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    string firstLine;
    if (!getline(cin, firstLine)) return 0;
    while (firstLine.empty() && getline(cin, firstLine)) {}

    stringstream ss(firstLine);
    int firstToken = 0, secondToken = 0;
    int comp_type = 1;
    int n = 0;

    ss >> firstToken;
    if (ss >> secondToken) {
        comp_type = firstToken;
        n = secondToken;
    } else {
        comp_type = 1;
        n = firstToken;
    }

    vector<int> vals(n);
    for (int i = 0; i < n; i++) {
        cin >> vals[i];
    }

    int a, b;
    cin >> a >> b;

    if (comp_type == 2) {
        run_case<std::greater<int>>(n, vals, a, b);
    } else if (comp_type == 3) {
        run_case<CustomOrder>(n, vals, a, b);
    } else {
        run_case<std::less<int>>(n, vals, a, b);
    }

    return 0;
}
