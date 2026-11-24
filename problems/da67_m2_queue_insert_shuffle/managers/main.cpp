#include "queue.h"
#include "student.h"
#include <iostream>
#include <vector>
#include <string>
#include <sstream>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    string firstLine;
    if (!getline(cin, firstLine)) return 0;
    while (firstLine.empty() && getline(cin, firstLine)) {}

    stringstream ss(firstLine);
    int n = 0, m = 0, pos = 0, dummy_pop = 0;
    ss >> n >> m >> pos;
    ss >> dummy_pop;

    CP::queue<int> q;
    // Offset mFront if dummy_pop > 0
    if (dummy_pop > 0) {
        for (int i = 0; i < dummy_pop; i++) q.push(-1);
        for (int i = 0; i < dummy_pop; i++) q.pop();
    }

    for (int i = 0; i < n; i++) {
        int x;
        cin >> x;
        q.push(x);
    }

    vector<int> items(m);
    for (int i = 0; i < m; i++) {
        cin >> items[i];
    }

    q.insert_shuffle(items, pos);
    q.print();

    return 0;
}
