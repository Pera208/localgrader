#include <iostream>
#include <vector>

using namespace std;

int main()
{
    int n, m;
    if (!(cin >> n >> m))
        return 0;

    vector<int> a(n);
    vector<int> pos(n + 1);

    for (int i = 0; i < n; i++)
    {
        cin >> a[i];
        pos[a[i]] = i;
    }

    while (m--)
    {
        int k;
        cin >> k;
        int idx = pos[k];
        int count = 0;
        for (int i = 0; i < idx; i++)
        {
            if (a[i] > k)
            {
                count++;
            }
        }
        cout << count << '\n';
    }

    return 0;
}
