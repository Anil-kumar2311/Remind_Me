import React, { useEffect, useState } from 'react';
import MatchList from '../components/MatchList';

const Home = () => {
  const [matches, setData] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      const res = await fetch(
        "" //here connect to api if reqd
      );
      const data = await res.json();
      if (data.status === "success") setData(data.data);
      setLoading(false);
    };

    fetchData();
  }, []);

  if (loading) return <p>Loading...</p>;

  return <div>Hello</div>; // some lines here - created dummy might be wrong
};

export default Home;
