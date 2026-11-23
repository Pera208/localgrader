#ifndef __STUDENT_H__
#define __STUDENT_H__

#include "list.h"

template<typename T>
size_t CP::list<T>::fix_wrong() {

  auto ptr = mHeader;
  int count = 0;

  do {
    if (ptr->next->prev != ptr)
    {
      count++;
      ptr->next->prev = ptr;
    }

    ptr = ptr->next;
  } while(ptr != mHeader);

  return count;
}

#endif
