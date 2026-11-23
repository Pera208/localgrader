#ifndef __STUDENT_H_
#define __STUDENT_H_
#include <algorithm>

template <typename T>
void CP::list<T>::merge(CP::list<CP::list<T>> &ls) {
  //write your code here
  node* end = mHeader->prev;
  for (auto it = ls.begin(); it != ls.end(); ++it) {
    if (it->mSize == 0) continue;
    
    end->next = it->mHeader->next;
    it->mHeader->next->prev = end;
    end = it->mHeader->prev;

    mSize += it->mSize;
    it->mSize = 0;
    it->mHeader->next = it->mHeader;
    it->mHeader->prev = it->mHeader;
  }

  end->next = mHeader;
  mHeader->prev = end;
}

#endif
