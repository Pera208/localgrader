#include <iostream>
#include <vector>
#include <string>
#include <sstream>
#include "priority_queue.h"
#include "student.h"

using namespace std;

template <typename Comp>
void run_test(int n, const vector<int>& vals) {
    CP::priority_queue<int, Comp> pq;
    for (int x : vals) {
        pq.push(x);
    }
    vector<int> ans = pq.unordered_index();
    if (!ans.empty()) {
        for (size_t i = 0; i < ans.size(); i++) {
            cout << ans[i] << (i + 1 == ans.size() ? "" : " ");
        }
    } else {
        cout << "None";
    }
    cout << "\n";
}

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    string firstLine;
    if (!getline(cin, firstLine)) return 0;
    while (firstLine.empty() && getline(cin, firstLine)) {}

    stringstream ss(firstLine);
    int firstToken = 0, secondToken = 0;
    int heap_type = 1; // 1 = Max-Heap (std::less<int>), 2 = Min-Heap (std::greater<int>)
    int n = 0;

    ss >> firstToken;
    if (ss >> secondToken) {
        heap_type = firstToken;
        n = secondToken;
    } else {
        heap_type = 1;
        n = firstToken;
    }

    vector<int> vals(n);
    for (int i = 0; i < n; i++) {
        cin >> vals[i];
    }

    if (heap_type == 2) {
        run_test<std::greater<int>>(n, vals);
    } else {
        run_test<std::less<int>>(n, vals);
    }

    return 0;
}
