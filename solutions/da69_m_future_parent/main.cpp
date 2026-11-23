#include <cassert>
#include <iostream>
#include "map_bst.h"
#include "student.h"

int main() {
  CP::map_bst<int, int> mp;
  int n,k,m,q,x;
  std::cin >> n >> q;
  for (int i=0;i<n;i++) {
    std::cin >> k >> m;
    mp[k] = m;
  }
  while (q--) {
    std::cin >> x;
    auto f = mp.future_parent(x);
    if (f == NULL) std::cout << -1 << "\n";
    else std::cout << f->first << " " << f->second << "\n";
  }
  return 0;
}
