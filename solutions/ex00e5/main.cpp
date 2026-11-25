#include <iostream>
#include <vector>
#include <algorithm>

using namespace std;

void recur(vector<string>& results, int maxlength, int& onesneeded, int onessofar, bool completed, string s) {
    if (onessofar >= onesneeded && !completed) {
        completed = true;    
    }
    if (completed && s.size() == maxlength) {
        results.push_back(s);
        return;
    } else if (s.size() == maxlength) return;
    

    recur(results, maxlength, onesneeded, 0, completed, s + "0");
    recur(results, maxlength, onesneeded, onessofar + 1, completed, s + "1");

}

int main() {
    // Solve ex00e5 (Consecutive Ones) here
    int n, onesneeded;
    cin >> n >> onesneeded;

    vector<string> results;

    recur(results, n, onesneeded, 0, false, "");

    sort(results.begin(), results.end());

    for (string s : results) {
        cout << s << '\n';
    }

    return 0;
}
