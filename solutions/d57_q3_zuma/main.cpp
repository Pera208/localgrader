#include <iostream>
#include <vector>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n, k, v;
    if (!(cin >> n >> k >> v)) return 0;

    vector<int> beads;
    beads.reserve(n + 1);

    for (int i = 0; i < n; ++i) {
        if (i == k) {
            beads.push_back(v);
        }
        int color;
        cin >> color;
        beads.push_back(color);
    }
    if (k == n) {
        beads.push_back(v);
    }

    int L = k;
    int R = k;
    int total = beads.size();
    bool exploded = false;

    while (L >= 0 && R < total && beads[L] == beads[R]) {
        int target_color = beads[L];
        int next_L = L;
        int next_R = R;

        while (next_L >= 0 && beads[next_L] == target_color) {
            next_L--;
        }
        while (next_R < total && beads[next_R] == target_color) {
            next_R++;
        }

        // On the first iteration, L and R overlap at index k, so subtract 1 extra
        int count = (next_R - next_L - 1);

        if (count >= 3) {
            L = next_L;
            R = next_R;
            exploded = true;
        } else {
            break;
        }
    }

    // If nothing exploded, reset boundaries so index k isn't printed twice
    if (!exploded) {
        L = k;
        R = k + 1;
    }

    bool first = true;
    for (int i = 0; i <= L; ++i) {
        if (!first) cout << ' ';
        cout << beads[i];
        first = false;
    }
    for (int i = R; i < total; ++i) {
        if (!first) cout << ' ';
        cout << beads[i];
        first = false;
    }
    
    // Only print newline if there was at least one bead output
    if (!first) {
        cout << '\n';
    }

    return 0;
}
