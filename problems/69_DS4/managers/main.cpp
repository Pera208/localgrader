// GRADER main: same commands as the student main (r a b k, p s n, q), plus checks on the
// student's list. A failed check prints "WRONG <code>" and stops. Everything outside
// rotate is kept cheap so the running time is mostly the student's rotate.
//
// Output (compared with the expected .out):
//   after each r:  "<val at a> <run at a> <val at b> <run at b> <segments>"
//                  (run = elements left in that segment from the cursor; "- 0" at end())
//   after each p:  "<segments> <size>", then the n segments as "len val"
//   SECRET
#include <iostream>
#include <cstdio>
#include <cctype>
#include <string>
#include <vector>
#include <utility>
#include <cstdlib>
#include "segment_list.h"
#include "student.h"

using namespace std;
typedef CP::SegmentList<int> SL;
typedef SL::node node;
typedef CP::Probe Probe;

const string SECRET = "A-X-O-L-O-T-L, my time has come to burn, I invoke the ancient power that I may return!";   // printed last; change before the exam

// ---------- fast input: read all of stdin once ----------
string in;
size_t pos = 0;
void readAll() {
  char b[1 << 16]; size_t n;
  while ((n = fread(b, 1, sizeof b, stdin)) > 0) in.append(b, n);
  in += " q";                                    // stop even if the input has no q
}
char readCmd() { while (isspace(in[pos])) pos++; return in[pos++]; }
long long readNum() {
  while (isspace(in[pos])) pos++;
  long long x = 0;
  while (isdigit(in[pos])) x = x * 10 + (in[pos++] - '0');
  return x;
}

// ---------- output ----------
string out;   // all output, written at the end (or at a failure)
void put(long long x) { out += to_string(x); out += ' '; }
void endLine() { out.back() = '\n'; }

// what a cursor points at: its value and how many copies are left in that segment
void putCursor(SL &L, SL::iterator it) {
  if (it.ptr == L.header()) { out += "- "; put(0); }
  else { put(it.ptr->val); put(it.ptr->len - it.off); }
}

// ---------- checks ----------
void fail(int code) {
  cout << out << "WRONG " << code << "\n";
  exit(0);
}

// moves a cursor from element index `from` to `to`, one segment at a time (no ++/--)
void moveCursor(SL::iterator &it, long long from, long long to) {
  long long k = to - from;
  while (k > 0) {
    long long room = it.ptr->len - it.off;
    if (k < room) { it.off += k; return; }
    k -= room; it.ptr = it.ptr->next; it.off = 0;
  }
  while (k < 0) {
    if (-k <= it.off) { it.off += k; return; }
    k += it.off; it.ptr = it.ptr->prev; it.off = it.ptr->len;
  }
}

// a cursor must point at a node that is not deleted, at an element inside it (or at the header with off 0)
void checkCursor(SL &L, SL::iterator it) {
  if (it.ptr == nullptr || it.ptr->dead) fail(1);
  if (it.ptr == L.header() ? it.off != 0 : (it.off < 0 || it.off >= it.ptr->len)) fail(2);
}

// the whole list: links, positive lengths, no equal neighbours, mSegs, mSize, no leaked nodes
void checkList(SL &L) {
  node *H = L.header();
  if (H->len != 0 || H->prev->dead || H->prev->next != H) fail(3);
  long long segs = 0, size = 0;
  for (node *n = H->next; n != H; n = n->next) {
    if (n->dead || n->next->dead || n->next->prev != n) fail(3);
    if (n->len <= 0 || (n->next != H && n->next->val == n->val)) fail(4);
    if (++segs > (long long)L.segments()) fail(5);
    size += n->len;
  }
  if (segs != (long long)L.segments() || size != L.size()) fail(5);
  if (Probe::news - Probe::dels != segs + 1) fail(6);   // node leaked
}

int main() {
  ios_base::sync_with_stdio(false);
  readAll();
  int K = readNum(), Q = readNum();
  vector<pair<long long, int>> segs(K);
  for (auto &s : segs) { s.first = readNum(); s.second = readNum(); }
  SL list(segs);
  SL::iterator A = list.begin(), B = list.begin();   // kept where rotate leaves them
  long long ia = 0, ib = 0;                          // element index of A and B
  while (Q--) {
    char c = readCmd();
    if (c == 'q') break;
    if (c == 'r') {
      long long a = readNum(), b = readNum(), k = readNum();
      moveCursor(A, ia, a); moveCursor(B, ib, b); ia = a; ib = b;
      long long news = Probe::news, dels = Probe::dels, size = list.size();
      list.rotate(A, B, k);
      if (Probe::news - news > 3 || Probe::dels - dels > 3) fail(7);   // copied or rebuilt nodes
      if (list.size() != size) fail(5);
      checkCursor(list, A); checkCursor(list, B);
      putCursor(list, A); putCursor(list, B); put(list.segments()); endLine();
    } else if (c == 'p') {
      long long s = readNum(), n = readNum();
      checkList(list);
      put(list.segments()); put(list.size()); endLine();
      node *x = list.header()->next;
      for (long long i = 0; i < s; i++) x = x->next;
      for (; n > 0 && x != list.header(); n--, x = x->next) { put(x->len); put(x->val); endLine(); }
    }
  }
  checkList(list);
  cout << out << SECRET << "\n";
}
