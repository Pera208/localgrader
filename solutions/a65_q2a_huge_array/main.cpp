#include <iostream>
#include <vector>
#include <algorithm>
#include <utility>

using namespace std;

int main() {
    // Solve a65_q2a_huge_array (Huge Array) here

    long long n, q; cin >> n >> q;
    // index, value (but at first it is only how many times first)
    vector<pair<long long, long long>> arrays;
    for (long long i = 0; i < n; i++) {
        long long num, r; cin >> num >> r;
        arrays.push_back({r, num});
    }

    // sort numbers first
    sort(arrays.begin(), arrays.end(), [](auto& p1, auto& p2){
        return p1.second < p2.second;
    });

    // make a prefix sum
    for (long long i = 1; i < arrays.size(); i++) {
        arrays[i].first = arrays[i - 1].first + arrays[i].first; 
    }

    // input questions
    vector<long long> questions;
    for (long long i = 0; i < q; i++) {
        long long que; cin >> que;
        questions.push_back(que);
    }

    for (long long idx : questions) {
        auto it = lower_bound(arrays.begin(), arrays.end(), idx, [](auto& element, long long value){
            return element.first < value;
        });

        cout << (*it).second << '\n';
    }

    return 0;
}
