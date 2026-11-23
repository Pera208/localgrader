#include <iostream>
#include <vector>
#include <algorithm>

using namespace std;

void markDescendant(vector<bool>& isDescendant, int idx, int limit, int& count) {
    if (idx >= limit) return;
    else {
        isDescendant[idx] = true;
        count++;
        markDescendant(isDescendant, (idx * 2) + 1, limit, count);
        markDescendant(isDescendant, (idx * 2) + 2, limit, count);
    }
}

int main() {
    // Solve da66_m1_heap_before_node (Heap Before Node) here
    int n, m;
    cin >> n >> m;
    vector<bool> isDescendant(n + 1, false);

    int count = 0;
    markDescendant(isDescendant, m, n, count);

    cout << n - count << '\n';
    for (int i = 0; i < isDescendant.size() - 1; i++) {
        if (isDescendant[i]) continue;
        else cout << i << ' ';
    }
    cout << '\n';

    return 0;
}
