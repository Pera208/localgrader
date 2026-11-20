#ifndef _CP_SEGMENT_LIST_INCLUDED_
#define _CP_SEGMENT_LIST_INCLUDED_

#include <vector>
#include <utility>

namespace CP {

// GRADER VERSION: same as the student's file, plus counters of what the student's code does
struct Probe {
  static inline long long news = 0, dels = 0, steps = 0;   // nodes created / nodes deleted / ++ and -- calls
};

template <typename T>
class SegmentList {
public:
  // one node = one segment: len copies of val
  class node {
  public:
    T val;
    long long len;
    node *prev, *next;
    bool dead;   // grader: set when the node is deleted (its memory is never reused, so this stays readable)
    node(const T &v, long long l, node *p, node *n) : val(v), len(l), prev(p), next(n), dead(false) { Probe::news++; }
    static void operator delete(void *p) { ((volatile node *)p)->dead = true; Probe::dels++; }
  };

  // points at element number off (0-based) inside segment ptr
  class iterator {
  public:
    node *ptr;
    long long off;
    iterator(node *p = nullptr, long long o = 0) : ptr(p), off(o) {}
    T &operator*() { return ptr->val; }
    iterator &operator++() {               // next element
      Probe::steps++;
      if (++off == ptr->len) { ptr = ptr->next; off = 0; }
      return *this;
    }
    iterator &operator--() {               // previous element
      Probe::steps++;
      if (off == 0) { ptr = ptr->prev; off = ptr->len; }
      --off;
      return *this;
    }
    bool operator==(const iterator &o) const { return ptr == o.ptr && off == o.off; }
    bool operator!=(const iterator &o) const { return !(*this == o); }
  };

protected:
  node *mHeader;      // circular list, the header holds no elements (len 0)
  size_t mSegs;       // number of segments
  long long mSize;    // number of elements

public:
  // segs = list of (len, val); neighbouring values are different
  SegmentList(const std::vector<std::pair<long long, T>> &segs) : mSegs(0), mSize(0) {
    mHeader = new node(T(), 0, nullptr, nullptr);
    mHeader->prev = mHeader->next = mHeader;
    for (auto &s : segs) insert(end(), s.first, s.second);
  }

  ~SegmentList() {}   // grader: nodes stay until the program ends

  iterator begin() { return iterator(mHeader->next, 0); }
  iterator end() { return iterator(mHeader, 0); }
  size_t segments() const { return mSegs; }
  long long size() const { return mSize; }
  node *header() const { return mHeader; }

  // inserts a segment of len copies of v just before it (it must be at the start of a segment)
  // and returns an iterator to it; the caller keeps neighbouring values different
  iterator insert(iterator it, long long len, const T &v) {
    node *n = new node(v, len, it.ptr->prev, it.ptr);
    it.ptr->prev->next = n;
    it.ptr->prev = n;
    mSegs++;
    mSize += len;
    return iterator(n, 0);
  }

  // removes the whole segment it points into and returns an iterator to the next segment
  iterator erase(iterator it) {
    node *n = it.ptr, *nx = n->next;
    n->prev->next = nx;
    nx->prev = n->prev;
    mSegs--;
    mSize -= n->len;
    delete n;
    return iterator(nx, 0);
  }

  void rotate(iterator &a, iterator &b, long long k);
};

}

#endif
