#include <iostream>
#include <vector>
#include <queue>
#include <stack>

#include "student.h"

void rotate_1(std::vector<std::queue<int>> &a, long long k);
void rotate_2(std::vector<std::stack<int>> &a, long long k);

void test_rotate_1(){
    int n;
    long long k;
    std::cin >> n >> k;
    std::vector<std::queue<int>> a(n);
    for (int i=0;i<n;i++){
        int a_i;
        std::cin >> a_i;
        for (int j=0;j<a_i;j++){
            int value;
            std::cin >> value;
            a[i].push(value);
        }
    }
    rotate_1(a,k);
    for (int i=0;i<n;i++){
        std::cout << "queue " << i+1 << " : ";
        while (!a[i].empty()){
            std::cout << a[i].front() << ' ';
            a[i].pop();
        }
        std::cout << '\n';
    }
    return;
}

void test_rotate_2(){
    int n;
    long long k;
    std::cin >> n >> k;
    std::vector<std::stack<int>> a(n);
    for (int i=0;i<n;i++){
        int a_i;
        std::cin >> a_i;
        for (int j=0;j<a_i;j++){
            int value;
            std::cin >> value;
            a[i].push(value);
        }
    }
    rotate_2(a,k);
    for (int i=0;i<n;i++){
        std::cout << "stack " << i+1 << " : ";
        while (!a[i].empty()){
            std::cout << a[i].top() << ' ';
            a[i].pop();
        }
        std::cout << '\n';
    }
    return;
}

int main (){
    int t;
    std::cin >> t;
    while (t--){
        int x;
        std::cin >> x;
        if (x==1){
            test_rotate_1();
        }
        if (x==2){
            test_rotate_2();
        }
        std::cout << "-------------------------\n";
    }
}