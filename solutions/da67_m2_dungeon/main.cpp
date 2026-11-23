#include <iostream>
#include <vector>
#include <queue>

using namespace std;

int main()
{
    int n, d, z;
    long long t;
    if (!(cin >> n >> d >> t >> z))
        return 0;

    vector<priority_queue<long long, vector<long long>, greater<long long>>> items(z);
    for (int i = 0; i < d; i++)
    {
        long long cost;
        int item;
        cin >> cost >> item;
        items[item].push(cost);
    }

    int demonslayed = 0;

    for (int i = 0; i < n; i++)
    {
        int q;
        cin >> q;
        vector<int> needed(q);
        for (int j = 0; j < q; j++)
        {
            cin >> needed[j];
        }

        long long demon_cost = 0;
        bool can_slay = true;

        for (int item_type : needed)
        {
            if (items[item_type].empty())
            {
                can_slay = false;
                break;
            }
            demon_cost += items[item_type].top();
            items[item_type].pop();
        }

        if (!can_slay || t < demon_cost)
        {
            break;
        }

        t -= demon_cost;
        demonslayed++;
    }

    cout << demonslayed << "\n";

    return 0;
}
