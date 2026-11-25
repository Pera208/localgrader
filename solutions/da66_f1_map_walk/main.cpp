#include <iostream>
#include <vector>
#include <algorithm>

using namespace std;

void recur(vector<string>& results, vector<vector<int>>& grid, vector<vector<bool>>& visited, string s, int row, int column) {
    // out of bounds
    if (row < 0 || column < 0 || row >= grid.size() || column >= grid[0].size()) return;
    // visited
    else if (visited[row][column] == true) {
        return;
    }
    // restriced
    else if (grid[row][column] == 1) {
        visited[row][column] = true;
        return;
    } else if (row == grid.size() - 1 && column == grid[0].size() - 1) {
        // done
        results.push_back(s);
        return;
    }

    visited[row][column] = true;

    recur(results, grid, visited, s + "A", row, column + 1);
    recur(results, grid, visited, s + "B", row + 1, column);
    recur(results, grid, visited, s + "C", row - 1, column);
    visited[row][column] = false;
}

int main() {
    // Solve da66_f1_map_walk (Map Walk) here

    // row and column is 1 indexed
    int rowSize, columnSize;
    cin >> rowSize >> columnSize;

    // 0 is normal, 1 is no entry
    vector<vector<int>> grid;
    for (int i = 0; i < rowSize; i++) {
        vector<int> temp;
        for (int j = 0; j < columnSize; j++) {
            int n; cin >> n;
            temp.push_back(n);
        }
        grid.push_back(temp);
    }

    vector<vector<bool>> visited(rowSize, vector<bool>(columnSize, false));
    vector<string> results;

    recur(results, grid, visited, "", 0, 0);

    for (string st : results) {
        cout << st << '\n';
    }

    cout << "DONE" << '\n';

    return 0;
}
