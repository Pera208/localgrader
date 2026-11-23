#ifndef _STUDENT_H_
#define _STUDENT_H_

// you can also include anything else here
using namespace std;
#include <algorithm>

std::vector<size_t> count_value(const std::map<long long,int> &data,const std::vector<std::pair<int,int>> &queries) {
  std::vector<size_t> r;
 
  vector<int> vals;
  for (auto m : data) {
    vals.push_back(m.second);
  }

  sort(vals.begin(), vals.end());
  for (auto& p : queries) {
    auto it = lower_bound(vals.begin(), vals.end(), p.first);
    auto it2 = upper_bound(vals.begin(), vals.end(), p.second);

    int res = it2 - it;
    if (res < 0) r.push_back(0);
    else r.push_back(res);
  }

  return r;
}

#endif
