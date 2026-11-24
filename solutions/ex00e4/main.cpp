#include <iostream>
#include <vector>
#include <algorithm>
#include <string>

using namespace std;

void recur(vector<string>& results, int maxlength, int needed1, int ones, string s) {
    if (ones > needed1) return;
    else if (s.size() - ones > maxlength - needed1) return;

    if (s.size() == maxlength) {
        results.push_back(s);
        return;
    }


    recur(results, maxlength, needed1, ones + 1, s + "1");
    recur(results, maxlength, needed1, ones, s + "0");
    
}

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(nullptr);

    // Solve ex00e4 (Gen Barcode) here
    int A, B; cin >> A >> B;

    vector<string> results;
    recur(results, B, A, 0, "");

    for (string s : results) {
        cout << s << '\n';
    }

    return 0;
}
