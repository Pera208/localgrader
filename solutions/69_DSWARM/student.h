#ifndef __STUDENT_H_
#define __STUDENT_H_

// You may include library here
#include "filter_vector.h"

template <typename T>
void CP::filter_vector<T>::insert(int index, const T &element)
{
  int target_idx = mSize;
  if (index < mFilteredSize)
  {
    int count = 0;
    for (int i = 0; i < mSize; i++)
    {
      if (in_bounds(mData[i]))
      {
        if (count == index)
        {
          target_idx = i;
          break;
        }
        count++;
      }
    }
  }

  ensureCapacity(mSize + 1);
  for (int i = mSize; i > target_idx; i--)
  {
    mData[i] = mData[i - 1];
  }

  mData[target_idx] = element;
  mSize++;
  if (in_bounds(element))
  {
    mFilteredSize++;
  }
}

template <typename T>
T &CP::filter_vector<T>::operator[](int index) const {
  // Write your code here
  int count = 0;
  for (int i = 0; i < mSize; i++) {
    if (in_bounds(mData[i])) {
      if (count == index) {
        return mData[i];
      }
      count++;
    }
  }
}

template <typename T>
void CP::filter_vector<T>::set_bounds(const T& min, const T& max) {
  // Write your code here
  mMin = min;
  mMax = max;
  mFilteredSize = 0;
  for (int i = 0; i < mSize; i++) {
    if (in_bounds(mData[i])) {
      mFilteredSize++;
    }
  }
  
}

#endif
