#ifndef __STUDENT_H_
#define __STUDENT_H_

#include <vector>
#include "queue.h"
#include <algorithm>

template <typename T>
void CP::queue<T>::remove_many(std::vector<size_t> pos)
{
  // your code here
  std::sort(pos.begin(), pos.end());

  int readIdx = 0;
  int writeIdx = 0;
  int posIdx = 0;

  while (readIdx < mSize) {
    
    if (posIdx != pos.size() && readIdx == pos[posIdx]) {
      posIdx++;
    } else {
      mData[(mFront + writeIdx) % mCap] = mData[(mFront + readIdx) % mCap];
      writeIdx++;
    }

    readIdx++;
  }

  mSize -= pos.size();
}

#endif
